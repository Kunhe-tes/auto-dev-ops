import { useState, useEffect, useRef } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Header, Steps } from '../../Shell'
import { task, save, tick, statuses, type Task, type Part } from '../../api'
import { legacyTree, type Tree } from '../../api/tree'
import Canvas from './components/Canvas'
import PageSettings from './components/PageSettings'
import Console, { type Drafts } from './components/Console'
import { useClarification } from './other/state/useClarification'
import './index.less'
export default function Studio() {
  const { taskId = '' } = useParams()
  return <Workspace key={taskId} taskId={taskId} />
}
function Workspace({ taskId }: { taskId: string }) {
  const [t, set] = useState(() => task(taskId))
  const [id, select] = useState(
    () =>
      t?.parts.find((x) => x.status === 'run')?.id ??
      t?.parts.find((x) => x.status !== 'accepted')?.id ??
      t?.parts[0]?.id ??
      '',
  )
  const [drafts, change] = useState<Drafts>({})
  const [search, filter] = useState('')
  const [error, show] = useState('')
  const [, time] = useState(Date.now())
  const latest = useRef(t)
  const chat = useClarification(t, id, (componentId, label, mutate) => {
    const current = latest.current
    if (!current || current.phase < 2 || current.phase >= 5) {
      return false
    }
    const next = structuredClone(current)
    const target = next.parts.find((part) => part.id === componentId)
    if (target?.status !== 'draft') {
      return false
    }
    mutate(target)
    return commit(next, target.name + ' · ' + label)
  })
  function commit(next: Task, label: string) {
    try {
      save(next, label)
      latest.current = next
      set(next)
      show('')
      return true
    } catch (e) {
      latest.current = task(taskId)
      set(latest.current)
      show(String(e))
      return false
    }
  }
  useEffect(() => {
    if (!t || t.error || !t.parts.some((p) => p.status === 'run')) {
      return
    }
    const timer = setInterval(() => {
      time(Date.now())
      const next = structuredClone(t)
      const event = tick(next)
      if (event) {
        commit(next, event)
      }
    }, 300)
    return () => clearInterval(timer)
  }, [t])
  if (!t) {
    return (
      <>
        <Header />
        <div className="pad">
          任务不可用　<Link to="/">返回首页</Link>
        </div>
      </>
    )
  }
  if (t.phase === 0) {
    return <Navigate replace to={'/development/' + taskId + '/review'} />
  }
  const p = t.parts.find((x) => x.id === id) ?? t.parts[0]
  const phase = t.phase
  const index = t.parts.indexOf(p)
  function edit(label: string, fn: (x: Part, next: Task) => void) {
    if (!t || t.phase === 5) {
      return
    }
    const next = structuredClone(t)
    fn(next.parts[index], next)
    commit(next, p.name + ' · ' + label)
  }
  function renderTree(tree: Tree): React.ReactNode {
    return tree.map((n) => {
      if (n.children.length) {
        return (
          <details open key={n.id + search + id}>
            <summary>{n.name}</summary>
            {renderTree(n.children)}
          </details>
        )
      }
      const part = t?.parts.find((part) => part.id === n.id)
      if (!part || !part.name.includes(search.trim())) {
        return null
      }
      return (
        <button
          key={n.id}
          className={'row ' + (n.id === id ? 'active' : '')}
          onClick={() => select(n.id)}
        >
          <span className="grow">{part.name}</span>
          <small>{statuses[part.status]}</small>
        </button>
      )
    })
  }
  function reopen() {
    if (
      (chat.hasDrafts() ||
        t?.parts.some(
          (part) =>
            part.clarification?.messages.length ||
            part.answers.length ||
            drafts[part.id]?.text.trim(),
        )) &&
      !confirm('重新确认拆分会清空当前的需求澄清记录和草稿，确定返回修改吗？')
    ) {
      return
    }
    if (t) {
      commit(
        { ...t, phase: 0, review: t.review ?? { tree: legacyTree(t.parts), messages: [] } },
        '返回拆分确认',
      )
    }
  }
  return (
    <div className="studioPage">
      <Header name={'auto-dev-ops　 /　' + t.pageName} />
      <Steps phase={phase} />
      <main className="studio">
        <div className="row guide">
          <h2>{t.pageName}</h2>
          <span>{t.routePath}</span>
          <PageSettings task={t} />
          <div className="grow" />
          {error && <span className="error">{error}</span>}
          {phase === 2 ? (
            <button onClick={reopen}>修改拆分方案</button>
          ) : phase === 5 ? (
            <strong>✓ 页面已验收 · 只读</strong>
          ) : (
            <button
              className="primary"
              disabled={phase !== 4}
              onClick={() => {
                if (
                  confirm(
                    '确认验收整页并锁定以下版本？\n' +
                      t.parts.map((x) => x.name + ' v' + x.version).join('\n'),
                  )
                ) {
                  edit('整页已锁定', (_, x) => {
                    x.locked = Object.fromEntries(x.parts.map((y) => [y.id, y.version]))
                    x.phase = 5
                  })
                }
              }}
            >
              验收整页并锁定版本
            </button>
          )}
        </div>
        <div className="workspace">
          <aside className="panel pad stack">
            <h3>
              组件树　
              <small>
                {t.parts.filter((x) => x.accepted).length} / {t.parts.length} 已验收
              </small>
            </h3>
            <input
              type="search"
              placeholder="搜索组件"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            {renderTree(t.review?.tree ?? legacyTree(t.parts))}
            {!t.parts.some((x) => x.name.includes(search.trim())) && <p>没有匹配的组件</p>}
            {phase >= 4 && (
              <>
                <b>版本清单</b>
                {t.parts.map((x) => (
                  <div key={x.id}>
                    {x.name}　v{x.accepted}
                  </div>
                ))}
              </>
            )}
          </aside>
          <Canvas t={t} id={id} select={select} />
          <aside className="panel rail">
            <div className="pad">
              <h3>
                {p.name}　<small>{statuses[p.status]}</small>
              </h3>
              <p>
                {p.description}{' '}
                {p.dep &&
                  ' · 依赖 ' +
                    t.parts
                      .filter((x) => (p.dependencies ?? [p.dep]).includes(x.id))
                      .map((x) => x.name)
                      .join('、')}
              </p>
            </div>
            <Console chat={chat} p={p} t={t} edit={edit} drafts={drafts} set={change} />
          </aside>
        </div>
      </main>
    </div>
  )
}
