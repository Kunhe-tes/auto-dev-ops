import type { Config, Menu } from './index'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function request(
  path: string,
  init: RequestInit,
  timeout: number,
  stream?: (response: Response) => Promise<unknown>,
): Promise<unknown> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (init.signal?.aborted) {
    abort()
  }
  init.signal?.addEventListener('abort', abort)
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(path, { ...init, signal: controller.signal })
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null)
      if (record(body) && record(body.error) && typeof body.error.message === 'string') {
        throw Error(body.error.message)
      }
      throw Error('请求失败（HTTP ' + response.status + '），请重试')
    }
    if (stream && response.headers.get('content-type')?.includes('text/event-stream')) {
      return await stream(response)
    }
    const json: unknown = await response.json()
    if (record(json) && json.success === false) {
      throw Error(typeof json.message === 'string' ? json.message : '请求失败，请重试')
    }
    return record(json) && 'data' in json ? json.data : json
  } catch (e) {
    if (controller.signal.aborted) {
      throw Error('请求超时，请重试')
    }
    throw e
  } finally {
    init.signal?.removeEventListener('abort', abort)
    clearTimeout(timer)
  }
}

export async function loadMenus(projectId: string) {
  const data = await request(
    '/api/projects/' + encodeURIComponent(projectId) + '/menus',
    { cache: 'no-store' },
    8000,
  )
  const ids = new Set<string>()
  const paths: string[] = []
  function parse(nodes: unknown): Menu[] {
    if (!Array.isArray(nodes)) {
      throw Error('菜单应为数组')
    }
    return nodes.map((node: unknown) => {
      if (
        !record(node) ||
        typeof node.name !== 'string' ||
        !node.name.trim() ||
        (typeof node.id !== 'string' && !Number.isSafeInteger(node.id)) ||
        (node.path != null && typeof node.path !== 'string')
      ) {
        throw Error('无效菜单项')
      }
      const id = String(node.id)
      if (!id.trim() || ids.has(id)) {
        throw Error('菜单 ID 为空或重复')
      }
      ids.add(id)
      if (typeof node.path === 'string' && node.path.startsWith('/')) {
        paths.push(node.path)
      }
      return { ...node, id, name: node.name, children: parse(node.children ?? []) }
    })
  }
  return { tree: parse(data), paths, source: 'api' as const }
}

interface OrderedMenu extends Omit<Menu, 'children'> {
  sort: number
  children: OrderedMenu[]
}
export function orderedMenus(nodes: Menu[], config: Config, key: string) {
  const { menu, routePath } = config
  let inserted = false
  let reference = ''
  function build(group: Menu[], parentId: string | null): OrderedMenu[] {
    const rows = group.map((node) => ({ ...node, children: build(node.children, node.id) }))
    if (menu.parentId === parentId) {
      const index = group.findIndex((x) => x.id === menu.referenceMenuId)
      const first = menu.position === 'first'
      if (first ? group.length > 0 || parentId !== null : index < 0) {
        throw Error('菜单位置已失效，请重新选择')
      }
      if (!first) {
        reference = group[index].name
      }
      const offset = first ? 0 : index + Number(menu.position === 'after')
      const entry = { id: 'new-' + key, name: menu.name, path: routePath, parentId, children: [] }
      rows.splice(offset, 0, entry)
      inserted = true
    }
    return rows.map((row, i) => ({ ...row, sort: i + 1 }))
  }
  const result = build(nodes, null)
  if (!inserted) {
    throw Error('未找到目标目录')
  }
  return { menus: result, reference }
}

export async function createTask(form: FormData, key: string) {
  const data = await request(
    '/api/tasks',
    { method: 'POST', headers: { 'Idempotency-Key': key }, body: form },
    30000,
  )
  if (!record(data) || typeof data.taskId !== 'string' || !/^[-\w]+$/.test(data.taskId)) {
    throw Error('后端未返回有效任务 ID，请检查接口后重试')
  }
  return {
    taskId: data.taskId,
    analysisId: data.analysisId,
    tree: data.tree,
    groups: data.groups,
    components: data.components,
    previewUrl: data.previewUrl,
  }
}
