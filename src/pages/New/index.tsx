import { useEffect, useRef, useState } from 'react'
import { Header, Original, Steps } from '../../Shell'
import { project, html } from '../../api'
import Configure from './components/Configure'
import './index.less'
type Project = Awaited<ReturnType<typeof project>>
export default function New() {
  const [info, set] = useState<Project>()
  const [error, show] = useState('')
  const [source, load] = useState('')
  const [file, pick] = useState<File>()
  const [open, toggle] = useState(false)
  const token = useRef(0)
  function init() {
    set(undefined)
    show('')
    const n = ++token.current
    project()
      .then((p) => {
        if (n === token.current) {
          set(p)
        }
      })
      .catch((e) => {
        if (n === token.current) {
          show(e.message)
        }
      })
  }
  useEffect(init, [])
  async function choose(f?: File) {
    if (!f) {
      return
    }
    const n = ++token.current
    show('')
    try {
      const body = await html(f)
      if (n === token.current) {
        load(body)
        pick(f)
      }
    } catch (e) {
      if (n === token.current) {
        show(String(e))
      }
    }
  }
  return (
    <>
      <Header name="新页面开发" />
      <Steps phase={0} />
      <main className="intake panel stack">
        <h2>上传 HTML 原型</h2>
        {error && (
          <div className="error" role="alert">
            {error} {!info && <button onClick={init}>重新读取</button>}
          </div>
        )}
        {!info ? (
          !error && '正在读取项目…'
        ) : (
          <>
            <p>
              当前项目　<b>{info.name}</b>　·　React　 /　{info.routes.length} 条已有路由
            </p>
            {info.menuSource === 'mock' && (
              <div role="status">
                菜单接口不可用，已使用模拟菜单。 <button onClick={init}>重新获取菜单</button>
              </div>
            )}
            <div
              className={file ? 'row' : 'drop'}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (e.dataTransfer.files.length !== 1) {
                  show('请一次选择一个文件')
                  return
                }
                void choose(e.dataTransfer.files[0])
              }}
            >
              {file ? (
                <>
                  <strong className="grow">
                    {file.name} · {file.size} B
                  </strong>
                  <button
                    onClick={() => {
                      token.current++
                      pick(undefined)
                      load('')
                      show('')
                    }}
                  >
                    移除
                  </button>
                </>
              ) : (
                <>
                  <div className="uploadIcon">↑</div>
                  <h3>拖拽 HTML 文件到这里</h3>
                  <p>支持 .html 和 .htm，最大 2 MB</p>
                </>
              )}
              <label className="btn">
                {file ? '替换文件' : '选择文件'}
                <input
                  type="file"
                  accept=".html,.htm"
                  onChange={(e) => {
                    void choose(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
            {file && (
              <div className="original">
                <Original source={source} />
              </div>
            )}
            <div className="row">
              <small className="grow">
                静态预览禁用脚本与外部资源。提交后可查看和调整拆分方案。
              </small>
              <button className="primary" disabled={!file} onClick={() => toggle(true)}>
                配置页面信息 →
              </button>
            </div>
            {open && file && <Configure file={file} info={info} close={() => toggle(false)} />}
          </>
        )}
      </main>
    </>
  )
}
