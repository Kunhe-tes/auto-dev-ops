import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Header, Steps } from '../../Shell'
import { save, task, scenario, type Task } from '../../api'
import { analyze, generate, retryAnalysis, revise } from '../../api/review'
import { components, describeTree } from '../../api/tree'

import Chat from '../../components/AssistantChat'
import './index.less'

export default function Review() {
  const { taskId = '' } = useParams()
  return <ReviewPage key={taskId} id={taskId} />
}
function ReviewPage({ id }: { id: string }) {
  const [t, set] = useState(() => task(id))
  const [stream, update] = useState('')
  const activeRequest = useRef<AbortController>()
  const [message, input] = useState('')
  const [error, show] = useState('')
  const [busy, working] = useState('')
  const [timeout, expire] = useState(false)

  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      activeRequest.current?.abort()
    }
  }, [])
  function commit(next: Task, event: string) {
    save(next, event)
    set(next)
    show('')
  }
  useEffect(() => {
    if (!t || t.phase !== 0 || t.review || t.error) {
      return
    }
    const current = t
    const controller = new AbortController()
    update('')
    activeRequest.current = controller
    let timer = 0
    const start = Date.now()
    async function poll() {
      if (controller.signal.aborted) {
        return
      }
      try {
        const result = await analyze(
          current,
          (value) => {
            if (!controller.signal.aborted) {
              update(value)
            }
          },
          controller.signal,
        )
        if (controller.signal.aborted) {
          return
        }
        if (!result || scenario() === 'timeout') {
          if (Date.now() - start > 60000) {
            expire(true)
            return
          }
          timer = window.setTimeout(poll, 2000)
          return
        }
        if (['analysis', 'tree'].includes(scenario() || '')) {
          throw Error(scenario() === 'tree' ? '组件树为空' : '分析失败')
        }
        commit(
          {
            ...current,
            analysisPreview: result.previewUrl ?? current.analysisPreview,
            review: { tree: result.tree, initial: result.reply, messages: [] },
            parts: components(result.tree),
          },
          '拆分方案待确认',
        )
      } catch (e) {
        if (!controller.signal.aborted) {
          show(String(e))
        }
      }
    }
    void poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [t])
  if (!t) {
    return (
      <main className="pad">
        任务不可用　<Link to="/">返回首页</Link>
      </main>
    )
  }
  if (t.phase !== 0) {
    return <Navigate replace to={'/development/' + id} />
  }
  const { review } = t
  const awaitingPlan = review?.initialStopped && !review.messages.some((m) => !m.stopped)
  function stop() {
    const controller = activeRequest.current
    if (!t || !controller || controller.signal.aborted) {
      return
    }
    controller.abort()
    working('')
    const next = review
      ? {
          ...t,
          review: {
            ...review,
            messages: [...review.messages, { text: message, reply: stream, stopped: true }],
          },
        }
      : {
          ...t,
          parts: [],
          review: { initial: stream, initialStopped: true, tree: [], messages: [] },
        }
    try {
      commit(next, '已停止生成')
      input('')
    } catch (e) {
      set(next)
      show(e instanceof Error ? e.message : '未能保存本次回答')
    }
  }
  async function perform(label: string, fn: () => Promise<void>, signal?: AbortSignal) {
    if (busy) {
      return
    }
    working(label)
    show('')
    try {
      await fn()
    } catch (e) {
      if (!signal?.aborted) {
        show(e instanceof Error ? e.message : '请求失败，请重试')
      }
    } finally {
      if (!signal?.aborted) {
        working('')
      }
    }
  }
  function send(text = message.trim()) {
    if (busy || !review || !t || !text) {
      return
    }
    const controller = new AbortController()
    activeRequest.current = controller
    void perform(
      'chat',
      async () => {
        input(text)
        const undo = /^撤销(?:上一次|上次)?(?:修改|操作)?[。！]?$/.test(text)
        update('')
        const result = await revise(
          t,
          review,
          text,
          (value) => {
            if (!controller.signal.aborted) {
              update(value)
            }
          },
          controller.signal,
        )
        if (controller.signal.aborted) {
          return
        }
        const { tree, reply } = result
        const messages = [...review.messages, { text, reply }]
        const previous = undo
          ? undefined
          : JSON.stringify(tree) === JSON.stringify(review.tree)
          ? review.previous
          : review.tree.length
          ? review.tree
          : undefined
        const nextParts = components(tree)
        commit(
          {
            ...t,
            review: {
              initialStopped: review.initialStopped,
              initial: review.initial ?? describeTree(review.tree),
              tree,
              previous,
              messages,
            },
            parts: nextParts,
          },
          undo ? '撤销修改' : '对话调整拆分',
        )
        input('')
      },
      controller.signal,
    )
  }
  function confirm() {
    if (!t || !review) {
      return
    }
    void perform('generate', async () => {
      const { previewUrl, tree } = await generate(t, review)
      if (mounted.current) {
        commit(
          { ...t, review: { ...review, tree }, parts: components(tree), previewUrl, phase: 2 },
          '已生成页面骨架',
        )
      }
    })
  }
  return (
    <>
      <Header name={'auto-dev-ops　 /　' + t.pageName} />
      <Steps phase="review" />
      <main className="splitReview">
        <div className="reviewHeading row">
          <div className="grow">
            <h1>确认拆分方案</h1>
            <p>
              {t.fileName}　·　{t.routePath}
            </p>
          </div>
          <div className="reviewActions">
            <button
              disabled={!review?.previous || !!busy || !!message.trim()}
              title={message.trim() ? '请发送或清空输入内容' : undefined}
              onClick={() => send('撤销修改')}
            >
              撤销修改
            </button>
            <button
              className="primary"
              disabled={!review || awaitingPlan || !!busy || !!message.trim()}
              title={message.trim() ? '请发送或清空输入内容' : undefined}
              onClick={confirm}
            >
              {busy === 'generate' ? '正在生成骨架…' : '确认拆分并开始需求澄清'}
            </button>
          </div>
        </div>
        <Chat
          failed={!!(error || timeout || t.error)}
          conversation={
            review && review.initial === undefined
              ? { ...review, initial: describeTree(review.tree) }
              : review
          }
          busy={busy}
          text={message}
          set={input}
          stop={stop}
          send={send}
          stream={stream}
        >
          {review && error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          {!review && (error || timeout || t.error) && (
            <div role="alert" className="error">
              <h2>{timeout ? '等待分析超时' : '暂时无法加载拆分方案'}</h2>
              <p>{error || t.error}</p>
              <button
                disabled={!!busy}
                onClick={() => {
                  expire(false)
                  show('')
                  set({ ...t, error: '' })
                }}
              >
                继续查询
              </button>
              {!timeout && (
                <button
                  disabled={!!busy}
                  onClick={() =>
                    void perform('retry', async () => {
                      const analysisId = await retryAnalysis(t)
                      if (mounted.current) {
                        commit({ ...t, error: '', analysisId, analysis: Date.now() }, '重新分析')
                      }
                    })
                  }
                >
                  重新分析
                </button>
              )}
            </div>
          )}
        </Chat>
      </main>
    </>
  )
}
