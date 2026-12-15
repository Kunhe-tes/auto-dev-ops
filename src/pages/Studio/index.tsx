import { useState, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Header, Steps } from '../../Shell'
import { task, save, tick, statuses, type Task, type Part } from '../../api'
import Canvas from './components/Canvas'
import Console, { type Drafts } from './components/Console'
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
      'f',
  )
  const [drafts, change] = useState<Drafts>({})
  const [search, filter] = useState('')
  const [error, show] = useState('')
  const [until, extend] = useState(Date.now() + 60000)
  const [clock, time] = useState(Date.now())
  const wait = clock > until
  function commit(next: Task, label: string) {
    try {
      save(next, label)
      set(next)
      show('')
    } catch (e) {
      set(task(taskId))
      show(String(e))
    }
  }
  useEffect(() => {
    if (!t || t.error || (t.phase === 0 ? wait : !t.parts.some((p) => p.status === 'run'))) {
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
  }, [t, wait])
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
  const p = t.parts.find((x) => x.id === id)!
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
  function move(delta: number) {
    edit('调整顺序', (_, next) => {
      const [part] = next.parts.splice(index, 1)
      next.parts.splice(index + delta, 0, part)
    })
  }
  return (
    <>
      <Header name={'auto-dev-ops　 /　' + t.pageName} />
      <Steps phase={phase} />
      {!phase ? (
        <main className="panel pad analysis">
          <h2>{t.error || (wait ? '等待超时' : '正在模拟分析原型…')}</h2>
          <p>
            {t.fileName} · {t.routePath} · {t.menu.name} {error}
          </p>
          <p>模拟环境将返回客户筛选示例组件树</p>
          {(wait || t.error) && (
            <button
              onClick={() => {
                extend(Date.now() + 60000)
                if (t.error) {
                  edit('重新分析', (_, x) => {
                    x.analysis = Date.now()
                    x.error = ''
                  })
                }
              }}
            >
              {t.error ? '重新分析' : '继续查询'}
            </button>
          )}
        </main>
      ) : (
        <main className="studio">
          <div className="row guide">
            <h2>{t.pageName}</h2>
            <span>{t.routePath}</span>
            <div className="grow" />
            {error && <span className="error">{error}</span>}
            {phase === 1 ? (
              <button className="primary" onClick={() => edit('确认拆分', (_, x) => (x.phase = 2))}>
                确认拆分并生成骨架
              </button>
            ) : phase === 2 ? (
              <>
                <button onClick={() => edit('返回拆分', (_, x) => (x.phase = 1))}>返回拆分</button>
                <button
                  className="primary"
                  onClick={() => edit('确认布局', (_, x) => (x.phase = 3))}
                >
                  确认布局，开始开发
                </button>
              </>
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
              {['筛选与查询', '结果操作'].map((g, i) => (
                <details open key={g + search + id}>
                  <summary>{g}</summary>
                  {t.parts
                    .filter((x) => +(x.kind === 2) === i && x.name.includes(search.trim()))
                    .map((x) => (
                      <button
                        key={x.id}
                        className={'row ' + (x.id === id ? 'active' : '')}
                        onClick={() => select(x.id)}
                      >
                        <span className="grow">{x.name}</span>
                        <small>{statuses[x.status]}</small>
                      </button>
                    ))}
                </details>
              ))}
              {!t.parts.some((x) => x.name.includes(search.trim())) && <p>没有匹配的组件</p>}
              <small>模拟分析 · 预设组件</small>
              <details>
                <summary>页面配置</summary>
                <p>原型　{t.fileName}</p>
                <p>路径　{t.routePath}</p>
                <p>菜单　{t.menu.name}</p>
                <p>
                  位置　
                  {t.menu.position === 'first'
                    ? '根菜单首项'
                    : ({
                        home: 'Home',
                        system: '系统管理',
                        child0: '系统管理 / 用户管理',
                        child1: '系统管理 / 角色管理',
                      }[t.menu.referenceMenuId || ''] || '') +
                      (t.menu.position === 'after' ? ' 后面' : ' 前面')}
                </p>
              </details>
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
                  {p.description} {p.dep && ' · 依赖 ' + t.parts.find((x) => x.id === p.dep)?.name}
                </p>
              </div>
              {phase === 1 ? (
                <form
                  key={id + p.name}
                  className="stack pad"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const value = String(new FormData(e.currentTarget).get('name')).trim()
                    if (value) {
                      edit('修改名称', (x) => (x.name = value))
                    }
                  }}
                >
                  组件名称
                  <input name="name" defaultValue={p.name} required maxLength={32} />
                  <button>保存名称</button>
                  <div className="row">
                    <button
                      type="button"
                      disabled={!index || p.kind === 2}
                      onClick={() => move(-1)}
                    >
                      上移
                    </button>
                    <button type="button" disabled={index !== 0} onClick={() => move(1)}>
                      下移
                    </button>
                  </div>
                  <p>按业务职责核对组件名称与顺序，确认后查看页面骨架。</p>
                </form>
              ) : phase === 2 ? (
                <div className="stack pad">
                  布局方式
                  {['stack', 'split'].map((v, i) => (
                    <button
                      key={v}
                      className={v === t.layout ? 'active' : ''}
                      onClick={() => edit('切换布局', (_, x) => (x.layout = v))}
                    >
                      {i ? '两列组合' : '全宽纵排'}
                    </button>
                  ))}
                </div>
              ) : (
                <Console p={p} t={t} edit={edit} drafts={drafts} set={change} />
              )}
            </aside>
          </div>
          <footer>研发记录　 {t.event}</footer>
        </main>
      )}
    </>
  )
}
