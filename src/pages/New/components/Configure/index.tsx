import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { reservedPaths, routeError, submit, type project, type Config } from '../../../../api'
import MenuPosition, { locationAt } from './components/MenuPosition'
import './index.less'
type Project = Awaited<ReturnType<typeof project>>
function suggest(reserved: Set<string>) {
  let path: string
  do {
    path =
      '/p-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36).padStart(6, '0').slice(-6)
  } while (reserved.has(path))
  return path
}
export default function Configure({
  file,
  info,
  close,
}: {
  file: File
  info: Project
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(file.name.replace(/\.html?$/i, ''))
  const [menu, setMenu] = useState<string>()
  const [reserved] = useState(() => reservedPaths(info.id, info.routes))
  const [suggestion] = useState(() => suggest(reserved))
  const [path, setPath] = useState(suggestion)
  const routePath = path.trim().replace(/\/$/, '') || '/'
  const warning = path.trim() ? routeError(routePath, reserved) : '请填写路由地址'
  const [placement, select] = useState(() => locationAt(info.tree, info.tree.length ? 1 : 0))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef({ json: '', id: '' })
  const go = useNavigate()
  useEffect(() => {
    const modal = dialog.current
    const trigger = document.activeElement
    modal?.showModal()
    return () => {
      modal?.close()
      if (trigger instanceof HTMLElement) {
        trigger.focus()
      }
    }
  }, [])

  const menuName = (menu ?? name).trim()

  async function create() {
    if (busy || warning) {
      return
    }
    if (!name.trim() || !menuName) {
      return setError('名称不能为空')
    }
    const config: Config = {
      projectId: info.id,
      pageName: name.trim(),
      routePath,
      menu: {
        name: menuName,
        parentId: placement.parentId,
        referenceMenuId: placement.referenceMenuId,
        position: placement.position,
      },
    }
    const json = JSON.stringify(config)
    if (request.current.json !== json) {
      request.current = { json, id: crypto.randomUUID() }
    }
    setBusy(true)
    try {
      go(
        '/development/' +
          (await submit(file, config, request.current.id, info, placement.directory)) +
          '/review',
      )
    } catch (e) {
      setBusy(false)
      setError(e instanceof Error ? e.message : '提交失败，请重试')
    }
  }
  return (
    <dialog
      className="configure"
      aria-labelledby="configure-title"
      ref={dialog}
      onCancel={(e) => {
        if (busy) {
          e.preventDefault()
        } else {
          close()
        }
      }}
    >
      <form
        className="stack"
        onChange={() => setError('')}
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        <h2 id="configure-title">配置页面信息</h2>
        <fieldset disabled={busy} className="stack">
          <div className="fields">
            <label>
              页面名称
              <input required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              路由地址
              <input
                required
                aria-invalid={!!warning}
                aria-describedby="path-hint"
                value={path}
                onChange={(e) => setPath(e.target.value)}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={menu !== undefined}
                onChange={(e) => setMenu(e.target.checked ? name : undefined)}
              />
              单独设置菜单名称
            </label>
            <span id="path-hint" className={warning ? 'error' : ''}>
              {warning || (path === suggestion ? '已自动生成，可修改' : '自定义路由地址')}
            </span>
          </div>
          {menu !== undefined && (
            <label>
              菜单名称
              <input required value={menu} onChange={(e) => setMenu(e.target.value)} />
            </label>
          )}
          {info.menuSource === 'mock' && (
            <small role="status">正在使用模拟菜单。提交内容会标记为模拟数据。</small>
          )}
          <MenuPosition
            nodes={info.tree}
            name={menuName}
            value={placement}
            disabled={busy}
            onChange={select}
          />
          {error && (
            <span role="alert" className="error">
              {error}
            </span>
          )}
          <div className="row">
            <div className="grow" />
            <button type="button" onClick={close}>
              取消
            </button>
            <button disabled={!!warning || !name.trim() || !menuName} className="primary">
              {busy ? '提交中…' : '确认并分析原型'}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  )
}
