import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { task, scenario } from '../../api'
import './index.less'
const customers = [
  ['锦城科技', '活跃'],
  ['蓉城制造', '待跟进'],
  ['川西能源', '活跃'],
  ['天府数据', '待跟进'],
]
export default function Preview() {
  const { taskId = '' } = useParams()
  const [t, set] = useState(() => task(taskId))
  const [id, select] = useState('')
  const [layout, change] = useState(t?.layout)
  const [q, input] = useState(''),
    [keyword, search] = useState(''),
    [status, filter] = useState(''),
    [s, setS] = useState('')
  const [chosen, check] = useState<string[]>([])
  const [notice, tell] = useState('')
  function send(type: string, componentId = '') {
    window.parent.postMessage(
      { version: 1, taskId, type, payload: { componentId } },
      location.origin,
    )
  }
  useEffect(() => {
    if (scenario() === 'preview') {
      return
    }
    function message(e: MessageEvent) {
      const m = e.data
      if (
        e.source !== parent ||
        e.origin !== location.origin ||
        m?.version !== 1 ||
        m.taskId !== taskId
      ) {
        return
      }
      if (m.type === 'SELECT_COMPONENT' && ['', 'f', 'r', 'b'].includes(m.payload?.componentId)) {
        select(m.payload.componentId)
      }
      if (m.type === 'PREVIEW_LAYOUT' && ['stack', 'split'].includes(m.payload?.layout)) {
        change(m.payload.layout)
      }
      if (m.type === 'REFRESH_PREVIEW') {
        set(task(taskId))
      }
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        send('EXIT_VIEWER')
      }
    }
    window.addEventListener('message', message)
    window.addEventListener('keydown', key)
    send('PREVIEW_READY')
    return () => {
      window.removeEventListener('message', message)
      window.removeEventListener('keydown', key)
    }
  }, [taskId])
  if (!t) {
    return <p>任务不可用</p>
  }
  const [f, r, b] = [...t.parts].sort((x, y) => x.kind - y.kind)
  const rows = customers.filter(
    ([name, st]) =>
      (!keyword || (f.live[0] === '精确匹配' ? name === keyword : name.includes(keyword))) &&
      (!status || status === st),
  )
  function reset() {
    input('')
    setS('')
    search('')
    filter('')
    check([])
    tell('')
  }
  return (
    <div className="demo">
      <small>模拟项目　 /　{t.menu.name}</small>
      <h2>{t.pageName}</h2>
      {t.phase === 1 ? (
        <div className="placeholder">页面开发中</div>
      ) : (
        <div className={layout === 'split' ? 'columns' : 'stack'}>
          {t.parts.map((p) => (
            <section
              key={p.id}
              className={id === p.id ? 'selected' : ''}
              onClick={() => {
                if (id) {
                  send('COMPONENT_SELECTED', p.id)
                }
              }}
            >
              <h3>{p.name}</h3>
              {!p.version ? (
                <div className="skeleton">
                  <i />
                  <i />
                  <i />
                </div>
              ) : p.kind === 0 ? (
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault()
                    search(q.trim())
                    filter(s)
                    tell('')
                    if (b.live[0] !== '跨页保留') {
                      check([])
                    }
                  }}
                >
                  <input
                    aria-label="客户名称"
                    placeholder="客户名称"
                    value={q}
                    onChange={(e) => input(e.target.value)}
                  />
                  <select aria-label="客户状态" value={s} onChange={(e) => setS(e.target.value)}>
                    <option value="">全部状态</option>
                    <option>活跃</option>
                    <option>待跟进</option>
                  </select>
                  <button className="primary">{f.tuned ? '搜索' : '查询'}</button>
                  <button type="button" onClick={reset}>
                    重置
                  </button>
                </form>
              ) : p.kind === 1 ? (
                <>
                  {rows.map(([name, st]) => (
                    <label className="row" key={name} style={{ paddingBlock: r.tuned ? 3 : 12 }}>
                      <input
                        type="checkbox"
                        checked={chosen.includes(name)}
                        onChange={(e) =>
                          check(
                            e.target.checked ? [...chosen, name] : chosen.filter((x) => x !== name),
                          )
                        }
                      />
                      <span className="grow">{name}</span>
                      {st}
                    </label>
                  ))}
                  {!rows.length && (
                    <p>
                      没有匹配的客户{' '}
                      {r.live[1] !== '仅提示无结果' && <button onClick={reset}>重置筛选</button>}
                    </p>
                  )}
                </>
              ) : (
                <>
                  已选 {chosen.length} 位客户　
                  <button
                    className="primary"
                    disabled={!chosen.length}
                    onClick={() => {
                      if (b.live[1] === '直接处理' || confirm('确认模拟处理？')) {
                        tell('已模拟处理 ' + chosen.length + ' 位客户')
                        check([])
                      }
                    }}
                  >
                    {b.tuned ? '标记为已跟进' : '批量操作'}
                  </button>
                  <p>{notice}</p>
                </>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
