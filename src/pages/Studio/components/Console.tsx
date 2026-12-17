import {
  summarize,
  generateSpec,
  message,
  review,
  run,
  saveDocument,
} from '../../../api/components'
import AssistantChat from '../../../components/AssistantChat'
import Answer from '../../../components/AssistantChat/components/Answer'
import type { Clarification } from '../other/state/useClarification'
import { steps, type Part, type Task } from '../../../api'
type TabState = { tab: number; text: string; spec?: string; knowledge?: string; fail: boolean }
export type Drafts = Record<string, TabState>
function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      {text
        .split('\n')
        .map((line, i) =>
          line.startsWith('#') ? (
            <h3 key={i}>{line.replace(/^#+ /, '')}</h3>
          ) : (
            <p key={i}>{line.replace(/^- /, '• ')}</p>
          ),
        )}
    </div>
  )
}
export default function Console({
  p,
  chat,
  t,
  edit,
  drafts,
  set,
}: {
  p: Part
  chat: Clarification
  t: Task
  edit: (label: string, fn: (x: Part) => void) => void
  drafts: Drafts
  set: (d: Drafts) => void
}) {
  const d = drafts[p.id] ?? {
    tab: p.status === 'draft' ? 0 : p.status === 'spec' ? 1 : 2,
    text: '',
    fail: false,
  }
  function change(v: Partial<TabState>) {
    set({ ...drafts, [p.id]: { ...d, ...v } })
  }
  const frozen = t.phase === 5,
    running = p.status === 'run',
    draft = p.status === 'draft'
  const example = ['把查询按钮改成搜索', '行距紧凑一点', '标记为已跟进', '调整为紧凑布局'][p.kind]
  const count = running
    ? Math.min(5, Math.floor((Date.now() - p.start) / 600))
    : p.status === 'failed'
    ? 5
    : p.version && ['preview', 'accepted'].includes(p.status)
    ? 6
    : 0
  const blocked = t.parts.find((x) => (p.dependencies ?? [p.dep]).includes(x.id) && !x.version)
  function answer(value: string) {
    const text = value.trim()
    if (!text) {
      return
    }
    edit('更新对话', message(text))
    change({ text: '' })
  }
  const knowledge = d.tab === 3
  const body = knowledge ? p.knowledge : p.spec
  const editor = knowledge ? d.knowledge : d.spec
  function update(value?: string) {
    change(knowledge ? { knowledge: value } : { spec: value })
  }
  return (
    <>
      <div className="tabs">
        {['对话', '需求规格', '开发进度', '组件知识'].map((label, i) => (
          <button
            key={label}
            className={d.tab === i ? 'active' : ''}
            onClick={() => change({ tab: i })}
          >
            {label}
          </button>
        ))}
      </div>
      {d.tab === 0 && draft && !frozen ? (
        <AssistantChat
          key={p.id}
          clarification
          conversation={p.clarification}
          failed={!!chat.error}
          busy={chat.busy ? 'chat' : ''}
          text={chat.text}
          set={chat.set}
          stream={chat.stream}
          send={chat.send}
          stop={chat.stop}
          actions={
            <button disabled={chat.busy || !p.clarification} onClick={chat.clear}>
              清空对话
            </button>
          }
          footer={
            <button
              className="primary confirmSpec"
              disabled={
                chat.busy ||
                !!chat.text.trim() ||
                !p.answers.length ||
                p.clarification?.canConfirm === false
              }
              onClick={() => {
                edit('生成需求规格', generateSpec)
                change({ tab: 1 })
              }}
            >
              确认需求并生成规格
            </button>
          }
        >
          {chat.error && (
            <div role="alert" className="error">
              {chat.error} <button onClick={chat.send}>重试</button>
            </div>
          )}
        </AssistantChat>
      ) : (
        <div className="stack pad">
          {d.tab === 0 ? (
            <>
              <b>组件对话 · 模拟</b>
              {p.clarification && (
                <details className="reviewChat">
                  <summary>需求澄清记录</summary>
                  <Answer text={p.clarification.initial ?? ''} />
                  {p.clarification.messages.map((turn, i) => (
                    <div key={i}>
                      <p className="mine">{turn.text}</p>
                      <Answer text={turn.reply} />
                      {turn.stopped && <small>已停止生成</small>}
                    </div>
                  ))}
                </details>
              )}
              {p.messages.map((m, i) => (
                <div className={m.startsWith('我：') ? 'mine' : 'bubble'} key={i}>
                  {m}
                </div>
              ))}
              {!frozen && (
                <>
                  {p.status === 'accepted' || p.status === 'preview' ? (
                    <>
                      <button onClick={() => change({ text: example })}>示例：{example}</button>
                      <textarea
                        aria-label="发送消息"
                        rows={3}
                        placeholder="描述需要微调的地方"
                        value={d.text}
                        onChange={(e) => change({ text: e.target.value })}
                      />
                      <button disabled={!d.text.trim()} onClick={() => answer(d.text)}>
                        发送
                      </button>
                    </>
                  ) : (
                    <p>请在需求规格或开发进度中继续。</p>
                  )}
                  {!!p.messages.length && (
                    <button
                      onClick={() => {
                        if (confirm('确认清空微调对话？')) {
                          edit('清空对话', (x) => {
                            x.messages = []
                          })
                        }
                      }}
                    >
                      清空对话
                    </button>
                  )}
                </>
              )}
            </>
          ) : d.tab === 2 ? (
            <>
              {draft || p.status === 'spec' ? (
                <p>请先确认需求规格。</p>
              ) : (
                <>
                  <b>开发任务　{count} / 6</b>
                  {steps.map((s, i) => (
                    <div key={s}>
                      {i < count
                        ? '✓'
                        : i === count && running
                        ? '◉'
                        : p.status === 'failed' && i === 5
                        ? '×'
                        : '○'}
                      　{s}
                    </div>
                  ))}
                  {blocked && <p>请先开发「{blocked.name}」</p>}
                  {p.feedback && <p>{p.feedback}</p>}
                  {['tickets', 'failed'].includes(p.status) && (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={d.fail}
                          onChange={(e) => change({ fail: e.target.checked })}
                        />{' '}
                        模拟本次构建失败
                      </label>
                      <button
                        className="primary"
                        disabled={!!blocked}
                        onClick={() => {
                          edit('启动开发', run(d.fail))
                          change({ fail: false })
                        }}
                      >
                        {p.status === 'failed' ? '重新开发' : '启动开发'}
                      </button>
                    </>
                  )}
                  {p.start > 0 && (
                    <details>
                      <summary>构建日志</summary>启动模拟开发
                      {steps.slice(0, count).map((s) => (
                        <p key={s}>完成 · {s}</p>
                      ))}
                      {p.status === 'failed' && <p className="error">构建失败，已保留上次预览</p>}
                    </details>
                  )}
                  {p.status === 'preview' && (
                    <>
                      <button className="primary" onClick={() => edit('验收通过', review(true))}>
                        验收通过 v{p.version}
                      </button>
                      <button onClick={() => edit('退回修改', review(false))}>退回修改</button>
                    </>
                  )}
                  {p.status === 'accepted' && <p>已验收 v{p.version}</p>}
                </>
              )}
            </>
          ) : (
            <>
              <b>{knowledge ? 'knowledge.md' : 'spec.md'}</b>
              {editor !== undefined && !frozen ? (
                <>
                  <textarea rows={12} value={editor} onChange={(e) => update(e.target.value)} />
                  <div className="row">
                    <button onClick={() => update()}>取消</button>
                    <button
                      className="primary"
                      disabled={!editor.trim() || running}
                      onClick={() => {
                        edit('保存文档', saveDocument(knowledge, editor))
                        update()
                      }}
                    >
                      保存
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Markdown text={body || '暂无内容'} />
                  {!frozen && (
                    <>
                      {(knowledge || body) && (
                        <button disabled={running} onClick={() => update(body)}>
                          编辑
                        </button>
                      )}
                      {knowledge ? (
                        <button
                          disabled={!p.messages.length && !p.spec}
                          onClick={() => update(summarize(p))}
                        >
                          总结知识
                        </button>
                      ) : (
                        p.status === 'spec' && (
                          <button
                            className="primary"
                            onClick={() => {
                              edit('生成开发任务', (x) => (x.status = 'tickets'))
                              change({ tab: 2 })
                            }}
                          >
                            确认规格并生成任务
                          </button>
                        )
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}
