import { useRef } from 'react'
import type { Task } from '../../../../api'
import './index.less'

interface Props {
  task: Task
}

function menuLocation(task: Task) {
  if (task.menuLocation) {
    return task.menuLocation
  }
  const { position, referenceMenuId } = task.menu
  if (position === 'first') {
    return '根菜单首项'
  }
  const legacyMenus: Record<string, string> = {
    home: '根目录 / Home',
    system: '根目录 / 系统管理',
    child0: '根目录 / 系统管理 / 用户管理',
    child1: '根目录 / 系统管理 / 角色管理',
  }
  const reference = legacyMenus[referenceMenuId ?? '']
  return reference ? reference + (position === 'after' ? ' 后面' : ' 前面') : '未记录'
}

export default function PageSettings({ task }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        type="button"
        className="pageSettingsTrigger"
        aria-haspopup="dialog"
        aria-label="查看页面配置"
        title="查看页面配置"
        onClick={() => dialog.current?.showModal()}
      >
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 2h4l.7 2.6 2.2 1.3 2.6-.7 2 3.5-1.9 1.9v2.8l1.9 1.9-2 3.5-2.6-.7-2.2 1.3L14 22h-4l-.7-2.6-2.2-1.3-2.6.7-2-3.5 1.9-1.9v-2.8L2.5 8.7l2-3.5 2.6.7 2.2-1.3z" />
          <circle cx="12" cy="12" r="3.5" />
        </svg>
      </button>
      <dialog className="pageSettings" aria-labelledby="pageSettingsTitle" ref={dialog}>
        <h2 id="pageSettingsTitle">页面配置</h2>
        <dl>
          <dt>页面名称</dt>
          <dd>{task.pageName}</dd>
          <dt>原型文件</dt>
          <dd>{task.fileName}</dd>
          <dt>路由地址</dt>
          <dd>
            <code>{task.routePath}</code>
          </dd>
          <dt>菜单名称</dt>
          <dd>{task.menu.name}</dd>
          <dt>菜单位置</dt>
          <dd>{menuLocation(task)}</dd>
        </dl>
        <form method="dialog">
          <button type="submit">关闭</button>
        </form>
      </dialog>
    </>
  )
}
