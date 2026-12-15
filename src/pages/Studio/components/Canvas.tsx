import { useEffect, useRef, useState } from 'react'
import { html, originals, type Task } from '../../../api'
import { Original } from '../../../Shell'
export default function Canvas({
  t,
  id,
  select,
}: {
  t: Task
  id: string
  select: (id: string) => void
}) {
  const [origin, setMode] = useState(false)
  const [full, expand] = useState(false)
  const [reload, set] = useState(0)
  const [state, ready] = useState('加载中…')
  const [source, load] = useState(originals.get(t.id))
  const [error, msg] = useState('')
  const ref = useRef<HTMLIFrameElement>(null)
  const url = new URL(t.previewUrl, location.href)
  const safe =
    url.origin === location.origin &&
    url.pathname === import.meta.env.BASE_URL + 'mock-preview/' + t.id
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        expand(false)
      }
    }
    function message(e: MessageEvent) {
      const m = e.data
      if (
        e.origin !== location.origin ||
        !ref.current ||
        ref.current.contentWindow !== e.source ||
        m?.version !== 1 ||
        m.taskId !== t.id
      ) {
        return
      }
      if (m.type === 'PREVIEW_READY') {
        ready('')
      }
      if (m.type === 'EXIT_VIEWER') {
        expand(false)
      }
      if (m.type === 'PREVIEW_ERROR') {
        ready('加载失败')
      }
      if (m.type === 'COMPONENT_SELECTED' && t.parts.some((p) => p.id === m.payload?.componentId)) {
        select(m.payload.componentId)
      }
    }
    window.addEventListener('message', message)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('message', message)
      window.removeEventListener('keydown', key)
    }
  }, [t.id, t.parts, select])
  useEffect(() => {
    if (state !== '加载中…' || origin) {
      return
    }
    const timer = setTimeout(() => ready('加载超时'), 4000)
    return () => clearTimeout(timer)
  }, [state, reload, origin])
  useEffect(() => {
    if (state || origin) {
      return
    }
    function send(type: string, payload: object) {
      ref.current?.contentWindow?.postMessage(
        { type, version: 1, taskId: t.id, payload },
        location.origin,
      )
    }
    send('REFRESH_PREVIEW', {})
    send('SELECT_COMPONENT', { componentId: full ? '' : id })
    send('PREVIEW_LAYOUT', { layout: t.layout })
  }, [t.updated, t.layout, t.id, id, full, state, origin])
  function refresh() {
    ready('加载中…')
    set((v) => v + 1)
  }
  return (
    <section className={'panel canvas ' + (full ? 'full' : '')}>
      <div className="row bar">
        {!full && (
          <>
            <button className={origin ? 'active' : ''} onClick={() => setMode(true)}>
              原型预览
            </button>
            <button
              className={!origin ? 'active' : ''}
              onClick={() => {
                if (origin) {
                  setMode(false)
                  refresh()
                }
              }}
            >
              开发预览
            </button>
          </>
        )}
        <div className="grow" />
        {!origin && (
          <>
            <button onClick={refresh}>刷新</button>
            <button onClick={() => expand(!full)}>{full ? '退出用户视角' : '用户视角'}</button>
          </>
        )}
      </div>
      {origin ? (
        source ? (
          <Original source={source} />
        ) : (
          <div className="pad">
            请重新选择原型，仅用于本次对照
            <input
              type="file"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) {
                  try {
                    const s = await html(f)
                    originals.set(t.id, s)
                    load(s)
                  } catch {
                    msg('文件无效')
                  }
                }
              }}
            />
            {error}
          </div>
        )
      ) : safe ? (
        <>
          {state && (
            <p className="pad">
              {state} <button onClick={refresh}>重新加载</button>
            </p>
          )}
          <iframe key={reload} ref={ref} title="开发预览" src={url.href} />
        </>
      ) : (
        <p>预览地址不可用</p>
      )}
    </section>
  )
}
