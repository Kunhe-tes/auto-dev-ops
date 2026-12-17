import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Header } from '../../Shell'
import { list, phases } from '../../api'
import './index.less'
function Illustration({ old = false }: { old?: boolean }) {
  return (
    <svg viewBox="0 0 240 180" className="art" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={old ? 'grey' : 'blue'} x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor={old ? '#c8d3e5' : '#98bcff'} />
        </linearGradient>
      </defs>
      <g stroke="currentColor" opacity=".25" strokeDasharray="4 4">
        <path d="M0 105 196 7M37 161 233 63M4 55 207 156M54 17 238 109" />
      </g>
      {[48, 25, 2].map((y, i) => (
        <g
          key={y}
          transform={'translate(0 ' + y + ')'}
          stroke="currentColor"
          strokeLinejoin="round"
        >
          <path
            d="M44 62v7q0 4 5 6l68 34q6 3 12 0l68-34q5-2 5-6v-7"
            fill="currentColor"
            opacity=".6"
          />
          <path
            d="M48 57 115 24Q123 20 131 24L198 57Q207 62 198 67L131 100Q123 104 115 100L48 67Q39 62 48 57Z"
            fill={i === 2 ? 'white' : old ? 'url(#grey)' : 'url(#blue)'}
          />
          {i === 2 && (
            <g transform="matrix(1 .5 -1 .5 123 62)" fill="currentColor" stroke="none">
              {old ? (
                <>
                  <rect x="-29" y="-18" width="56" height="6" rx="3" />
                  <rect x="-29" y="-4" width="38" height="6" rx="3" />
                  <rect x="-29" y="10" width="49" height="6" rx="3" />
                </>
              ) : (
                <path d="M-6-28H6V-6H28V6H6V28H-6V6H-28V-6H-6Z" />
              )}
            </g>
          )}
        </g>
      ))}
      <path
        fill="currentColor"
        d="m50 27 3 8 8 3-8 3-3 8-3-8-8-3 8-3zM199 109l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"
      />
    </svg>
  )
}
export default function Dashboard() {
  const [q, search] = useState('')
  const tasks = list().filter((t) => t.pageName.includes(q.trim()))
  return (
    <>
      <Header />
      <main className="home">
        <h1>研发工作台</h1>
        <p>选择研发方式，或继续最近的页面任务。</p>
        <div className="choices">
          <Link to="/development/new">
            <Illustration />
            <h2>新页面开发</h2>
            <p>上传 HTML 原型，从零构建页面</p>
            <strong>开始开发　→</strong>
          </Link>
          <section>
            <Illustration old />
            <h2>旧页面改造</h2>
            <p>基于已有页面，调整布局与功能</p>
            <small>即将开放</small>
          </section>
        </div>
        <div className="row recent">
          <h2>最近研发任务</h2>
          <div className="grow" />
          <input
            type="search"
            placeholder="搜索任务"
            aria-label="搜索任务"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="panel records">
          <div>
            <span>页面名称</span>
            <span>所属项目</span>
            <span>当前阶段</span>
            <span>更新时间</span>
            <span>操作</span>
          </div>
          {tasks.map((t) => (
            <Link key={t.id} to={'/development/' + t.id + (t.phase === 0 ? '/review' : '')}>
              <span>
                <svg width="32" height="32" viewBox="0 0 32 32">
                  <rect width="32" height="32" rx="8" fill="#eef4ff" />
                  <path
                    stroke="#3868dc"
                    fill="none"
                    strokeWidth="1.5"
                    d="M10 8h8l4 4v12H10zM17 8v5h5m-9 4h6m-6 3h5"
                  />
                </svg>
                {t.pageName}
              </span>
              <span>auto-dev-ops</span>
              <span>
                <small className={'phase p' + t.phase}>
                  {t.phase === 0 ? '拆分确认' : phases[t.phase]}
                </small>
              </span>
              <span>
                {new Date(t.updated).toLocaleString('zh-CN', {
                  month: '2-digit',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })}
              </span>
              <span>{t.phase === 5 ? '查看详情' : '继续研发'}　→</span>
            </Link>
          ))}
          {!tasks.length && <p className="pad">暂无匹配任务</p>}
        </div>
      </main>
    </>
  )
}
