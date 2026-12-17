import { Link } from 'react-router-dom'
import { mock, phases, scenario } from './api'
export function Header({ name }: { name?: string }) {
  return (
    <header>
      <Link to="/" className="logo">
        <svg width="34" height="34" viewBox="0 0 36 36">
          <path fill="#245dff" d="M1 30 15 5h8L9 30zM13 30l10-18 12 18h-9l-3-6-3 6z" />
        </svg>
        Auto DevOps
      </Link>
      {name && <span className="crumb">/　{name}</span>}
      <div className="grow" />
      {mock && (
        <details className="env">
          <summary>
            <i />
            模拟环境⌄
          </summary>
          <div className="pop">
            <label htmlFor="mock-scenario">模拟场景</label>
            <select
              id="mock-scenario"
              defaultValue={scenario() || ''}
              onChange={(e) => {
                sessionStorage.setItem('devops-scenario', e.target.value)
                e.target.blur()
              }}
            >
              {[
                '默认',
                '项目读取失败',
                '空菜单',
                '提交失败',
                '分析失败',
                '分析超时',
                '空组件树',
                '画布超时',
                '锁定冲突',
              ].map((n, i) => (
                <option
                  key={n}
                  value={
                    [
                      '',
                      'project',
                      'empty',
                      'submit',
                      'analysis',
                      'timeout',
                      'tree',
                      'preview',
                      'conflict',
                    ][i]
                  }
                >
                  {n}
                </option>
              ))}
            </select>
            <small>选择后重试相应操作</small>
          </div>
        </details>
      )}
      <span className="avatar">AD</span>
    </header>
  )
}
export function Steps({ phase }: { phase: number | 'review' }) {
  const current = phase === 'review' ? 1 : phase
  return (
    <div className="stages">
      {phases.slice(0, 5).map((name, i) => (
        <div key={name} className={i <= current ? 'on' : ''}>
          <b>{i < current ? '✓' : i + 1}</b>
          {name}
        </div>
      ))}
    </div>
  )
}
export function Original({ source }: { source: string }) {
  return (
    <iframe
      title="静态原型"
      sandbox=""
      srcDoc={
        '<meta http-equiv="Content-Security-Policy" content="default-src ' +
        "'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'" +
        '">' +
        source
      }
    />
  )
}
