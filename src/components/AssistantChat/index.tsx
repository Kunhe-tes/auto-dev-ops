import { useEffect, useRef, type ReactNode } from 'react'
import type { Conversation } from '../../api/tree'
import Answer from './components/Answer'
import './index.less'

interface Props {
  failed: boolean
  conversation?: Conversation
  clarification?: boolean
  actions?: ReactNode
  footer?: ReactNode
  busy: string
  text: string
  stream: string
  set: (text: string) => void
  send: () => void
  stop: () => void
  children: ReactNode
}
export default function Chat({
  conversation,
  clarification,
  actions,
  footer,
  busy,
  text,
  set,
  send,
  stop,
  stream,
  failed,
  children,
}: Props) {
  const log = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const follow = useRef(true)
  const waiting = busy === 'chat' || (!conversation && !clarification)
  const blocked = (!conversation && !clarification) || !!busy
  const count = conversation?.messages.length
  useEffect(() => {
    if (busy === 'chat' && !stream) {
      follow.current = true
    }
    if (log.current && follow.current) {
      log.current.scrollTop = log.current.scrollHeight
    }
  }, [count, busy, stream, failed])
  useEffect(() => {
    if (!busy && count) {
      box.current?.focus({ preventScroll: true })
    }
  }, [count, busy])
  function submit() {
    if (!blocked && text.trim()) {
      send()
    }
  }
  return (
    <section className="panel reviewChat">
      <div className="reviewBar row">
        <div className="spark">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M10 3C9 10 8 11 1 12c7 1 8 2 9 9 1-7 2-8 9-9M19 0q0 5-5 5 5 0 5 5 0-5 5-5-5 0-5-5" />
          </svg>
        </div>
        <h2>{clarification ? '需求澄清' : '拆分助手'}</h2>
        {import.meta.env.DEV &&
          !import.meta.env.VITE_API_PROXY_TARGET &&
          import.meta.env.VITE_DEVOPS_MOCK !== 'false' && (
            <small>{clarification ? '模拟' : '模拟分析'}</small>
          )}
        {actions}
      </div>
      <div
        className="conversation"
        role="log"
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
        }}
      >
        {conversation?.initial && <Answer text={conversation.initial} />}
        {conversation?.initialStopped && (
          <small className="stopped">
            {clarification ? '已停止生成' : '已停止生成 · 发送“继续”获取完整方案'}
          </small>
        )}
        {conversation?.messages.map(({ text, reply, stopped }, index) => (
          <div key={index}>
            <p className="outgoing">{text}</p>
            <Answer text={reply} />
            {stopped && (
              <small className="stopped">
                {clarification ? '已停止生成' : '已停止生成 · 本次修改未应用'}
              </small>
            )}
          </div>
        ))}
        {busy === 'chat' && text && <p className="outgoing">{text}</p>}
        {waiting && !failed && (
          <Answer
            streaming
            text={
              stream ||
              (clarification ? '正在思考…' : conversation ? '正在调整方案…' : '正在分析原型…')
            }
          />
        )}
        {children}
      </div>
      <div className="compose">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <textarea
            ref={box}
            aria-label={clarification ? '澄清需求' : '调整拆分结构'}
            placeholder={
              clarification
                ? '描述组件需求，或继续提问…'
                : '告诉拆分助手你想怎么改，例如把筛选条件拆分为关键词和状态…'
            }
            rows={2}
            disabled={blocked}
            value={busy === 'chat' ? '' : text}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
          />
          <div className="row">
            <small className="grow">Enter 发送 · Shift + Enter 换行</small>
            {waiting && !failed ? (
              <button
                key="stop"
                type="button"
                className="primary stop"
                aria-label="停止生成"
                title="停止生成"
                onClick={stop}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor" />
                </svg>
              </button>
            ) : (
              <button
                key="send"
                type="submit"
                className="primary"
                aria-label="发送"
                disabled={blocked || !text.trim()}
              >
                ↑
              </button>
            )}
          </div>
        </form>
        {footer}
      </div>
    </section>
  )
}
