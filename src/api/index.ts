import { type Conversation, type SplitReview, parseTree, components, legacyTree } from './tree'

import { loadMenus, orderedMenus, createTask } from './menus'
export const mock = import.meta.env.DEV && import.meta.env.VITE_DEVOPS_MOCK !== 'false'
export const phases = ['上传原型', '拆分确认', '组件拆分', '组件开发', '整页验收', '已完成']
export const statuses = {
  draft: '待澄清',
  spec: '待确认',
  tickets: '待开发',
  run: '开发中',
  failed: '构建失败',
  preview: '待验收',
  accepted: '已验收',
}
export const steps = [
  '确认联动契约',
  '布局与基础交互',
  '接入模拟数据',
  '处理异常状态',
  '验证组件联动',
  '更新开发预览',
]
export interface Menu {
  id: string
  name: string
  path?: string | null
  children: Menu[]
}
export interface Config {
  projectId: string
  pageName: string
  routePath: string
  menu: {
    name: string
    parentId: string | null
    referenceMenuId: string | null
    position: 'before' | 'after' | 'first'
  }
}
export interface Part {
  id: string
  name: string
  description: string
  kind: number
  dependencies?: string[]
  dep: string
  status: keyof typeof statuses
  version: number
  accepted: number
  clarification?: Conversation & { canConfirm?: boolean }
  answers: string[]
  messages: string[]
  spec: string
  knowledge: string
  start: number
  fail: boolean
  tuned: boolean
  live: string[]
  feedback: string
}
export interface Task extends Config {
  id: string
  review?: SplitReview
  analysisId?: string
  analysisPreview?: string
  menuLocation?: string
  fileName: string
  phase: number
  updated: number
  analysis: number
  layout?: string
  parts: Part[]
  event: string
  locked: Record<string, number>
  error: string
  previewUrl: string
}
const key = 'auto-dev-ops:p1:tasks:v1'

export const originals = new Map<string, string>()
export function scenario() {
  return mock ? sessionStorage.getItem('devops-scenario') : null
}
function fresh(config: Config, id: string, fileName: string): Task {
  const parts: Part[] = ['筛选条件', '结果列表', '批量操作'].map((name, kind) => ({
    id: 'frb'[kind],
    name,
    kind,
    description: ['发布关键词与客户状态', '显示匹配结果并管理勾选状态', '处理选中客户'][kind],
    dep: ['', 'f', 'r'][kind],
    status: 'draft',
    version: 0,
    accepted: 0,
    answers: [],
    messages: [],
    spec: '',
    knowledge: '',
    start: 0,
    fail: false,
    tuned: false,
    live: [],
    feedback: '',
  }))
  return {
    ...config,
    id,
    fileName,
    phase: 0,
    analysis: Date.now(),
    updated: Date.now(),
    parts,
    event: '已提交原型',
    locked: {},
    error: '',
    previewUrl: import.meta.env.BASE_URL + 'mock-preview/' + id,
  }
}
function valid(t: Task) {
  return (
    !!t &&
    typeof t.id === 'string' &&
    typeof t.pageName === 'string' &&
    typeof t.routePath === 'string' &&
    typeof t.fileName === 'string' &&
    typeof t.menu?.name === 'string' &&
    typeof t.previewUrl === 'string' &&
    /^[-\w]+$/.test(t.id) &&
    (t.menuLocation === undefined || typeof t.menuLocation === 'string') &&
    typeof t.event === 'string' &&
    typeof t.error === 'string' &&
    Number.isFinite(t.analysis) &&
    Array.isArray(t.parts) &&
    t.parts.every(
      (p) =>
        p &&
        (!p.clarification ||
          (typeof p.clarification.initial === 'string' &&
            (p.clarification.initialStopped === undefined ||
              typeof p.clarification.initialStopped === 'boolean') &&
            (p.clarification.canConfirm === undefined ||
              typeof p.clarification.canConfirm === 'boolean') &&
            Array.isArray(p.clarification.messages) &&
            p.clarification.messages.every(
              (m) =>
                m &&
                typeof m.text === 'string' &&
                typeof m.reply === 'string' &&
                (m.stopped === undefined || typeof m.stopped === 'boolean'),
            ))) &&
        typeof p.description === 'string' &&
        typeof p.feedback === 'string' &&
        Number.isFinite(p.start) &&
        Number.isInteger(p.accepted),
    ) &&
    Number.isFinite(t.updated) &&
    Number.isInteger(t.phase) &&
    !!phases[t.phase] &&
    (t.parts.length > 0 ||
      (t.phase === 0 && (!!t.review?.initial || t.review?.initialStopped === true))) &&
    new Set(t.parts.map((p) => p.id)).size === t.parts.length &&
    t.parts.every(
      (p) =>
        p.kind >= 0 &&
        p.kind <= 3 &&
        Number.isInteger(p.kind) &&
        typeof p.id === 'string' &&
        typeof p.dep === 'string' &&
        (!p.dependencies || Array.isArray(p.dependencies)) &&
        typeof p.name === 'string' &&
        Object.hasOwn(statuses, p.status) &&
        Number.isInteger(p.version) &&
        [p.answers, p.live, p.messages].every(
          (a) => Array.isArray(a) && a.every((x) => typeof x === 'string'),
        ) &&
        typeof p.spec === 'string' &&
        typeof p.knowledge === 'string',
    )
  )
}
function restore(t: Task): Task[] {
  try {
    if (!valid(t)) {
      return []
    }
    for (const part of t.parts) {
      if (!part.clarification && part.status === 'draft' && part.messages.length) {
        const [initial, ...history] = part.messages
        part.clarification = {
          initial,
          messages: part.answers.map((text, i) => ({ text, reply: history[i * 2 + 1] ?? '' })),
        }
        part.messages = []
      }
    }
    // Older tasks used 1 for skeleton preview and 2 for layout selection.
    if (t.phase === 1 || t.phase === 2) {
      t.phase = 2
      if (/布局|返回拆分/.test(t.event)) {
        t.event = '组件拆分'
      }
    }
    if (t.review) {
      if (
        (t.review.initial !== undefined && typeof t.review.initial !== 'string') ||
        (t.review.initialStopped !== undefined && typeof t.review.initialStopped !== 'boolean')
      ) {
        return []
      }
      const tree =
        t.phase === 0 &&
        (t.review.initial || t.review.initialStopped === true) &&
        Array.isArray(t.review.tree) &&
        !t.review.tree.length
          ? []
          : parseTree(t.review.tree)
      const ids = components(tree).map((p) => p.id)
      if (
        ids.length !== t.parts.length ||
        !t.parts.every((p, i) => p.id === ids[i]) ||
        !Array.isArray(t.review.messages) ||
        !t.review.messages.every(
          (m) =>
            typeof m.text === 'string' &&
            typeof m.reply === 'string' &&
            (m.stopped === undefined || typeof m.stopped === 'boolean'),
        )
      ) {
        return []
      }
      if (t.review.previous) {
        t.review.previous = parseTree(t.review.previous)
      }
      t.review.tree = tree
    } else if (t.phase === 0 && t.analysisId === undefined && !t.error) {
      t.phase = 0
      t.review = { tree: legacyTree(t.parts), messages: [] }
    }
    return [t]
  } catch {
    return []
  }
}
function read(): Task[] {
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const items = JSON.parse(raw)
      if (Array.isArray(items)) {
        return items.flatMap(restore)
      }
    }
  } catch {
    return []
  }
  if (!mock) {
    return []
  }
  const samples = ['客户管理', '订单中心', '数据概览', '客户查询'].map((pageName, i) => {
    const t = fresh(
      {
        pageName,
        projectId: 'p1',
        routePath: ['/customers', '/orders', '/overview', '/demo-customer-search'][i],
        menu: { name: pageName, parentId: null, referenceMenuId: 'home', position: 'after' },
      },
      'demo' + i,
      pageName + '.html',
    )
    t.updated -= [720000, 10800000, 86400000, 60000][i]
    t.phase = [3, 2, 5, 0][i]
    if (i === 3) {
      t.review = { tree: legacyTree(t.parts), messages: [] }
    }
    t.event = phases[t.phase]
    t.parts.forEach((p) => {
      if (i === 2 || (!i && !p.kind)) {
        p.status = 'accepted'
        p.accepted = p.version = 1
        p.spec = '# ' + p.name + '\n' + p.description
        p.knowledge = p.spec
        if (i === 2) {
          t.locked[p.id] = 1
        }
      }
    })
    return t
  })
  try {
    persist(samples)
  } catch {
    return []
  }
  return samples
}
function persist(list: Task[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    throw Error('本地存储不可用或空间不足，请检查浏览器设置')
  }
}
export function list() {
  return read().sort((a, b) => b.updated - a.updated)
}
export function task(id: string) {
  return read().find((t) => t.id === id)
}
export function save(t: Task, event: string) {
  const all = read(),
    prev = all.find((x) => x.id === t.id)
  if (prev && (prev.updated !== t.updated || prev.phase === 5)) {
    throw Error('任务已更新，请刷新后重试')
  }
  if (
    t.phase === 5 &&
    (scenario() === 'conflict' ||
      t.parts.some(
        (p) =>
          !p.version ||
          p.version !== p.accepted ||
          p.status !== 'accepted' ||
          t.locked[p.id] !== p.version,
      ))
  ) {
    throw Error('版本冲突，请重新核对')
  }
  if (t.phase === 2 && t.parts.some((p) => p.status !== 'draft')) {
    t.phase = 3
  }
  if (t.phase === 3 || t.phase === 4) {
    t.phase = t.parts.every((p) => p.status === 'accepted' && p.accepted === p.version) ? 4 : 3
  }
  t.event = event
  t.updated = Math.max(Date.now(), t.updated + 1)
  persist([t, ...all.filter((x) => x.id !== t.id)])
}
const projectRoutes = ['/', '/users', '/roles']
const pathKey = (value: string) => value.trim().replace(/\/$/, '').toLowerCase()
export function reservedPaths(projectId: string, existing: string[]) {
  return new Set(
    [
      ...existing,
      ...list()
        .filter((t) => t.projectId === projectId)
        .map((t) => t.routePath),
    ].map(pathKey),
  )
}
export function routeError(path: string, reserved: Set<string>) {
  if (!/^\/[\w\-\u4e00-\u9fa5]+(\/[\w\-\u4e00-\u9fa5]+)*$/.test(path) && path !== '/') {
    return '请输入以 / 开头的页面路径，例如 /clients'
  }
  return reserved.has(pathKey(path)) ? '该路由已被项目或研发任务占用，请换一个地址' : ''
}
export async function project() {
  const id = 'p1'
  const result = await loadMenus(id).catch(() => ({
    tree: [
      { name: 'Home', id: 'home', path: '/', children: [] },
      {
        name: '系统管理',
        id: 'system',
        children: ['用户管理', '角色管理'].map((name, i) => ({
          name,
          id: 'child' + i,
          path: projectRoutes[i + 1],
          children: [],
        })),
      },
    ],
    paths: [],
    source: 'mock' as const,
  }))
  if (scenario() === 'project') {
    throw Error('项目加载失败')
  }
  const empty = scenario() === 'empty'
  return {
    id,
    name: 'auto-dev-ops',
    tree: empty ? [] : result.tree,
    menuSource: empty ? ('mock' as const) : result.source,
    routes: [...new Set([...projectRoutes, ...result.paths])],
  }
}
export async function html(file: File) {
  if (!/\.html?$/i.test(file.name) || file.size > 2000000) {
    throw Error('请选择不超过 2 MB 的 HTML 文件')
  }
  const content = await file.text()
  if (!content.trim()) {
    throw Error('文件内容为空')
  }
  return content
}
export async function submit(
  file: File,
  c: Config,
  key: string,
  info: Awaited<ReturnType<typeof project>>,
  directory: string,
) {
  const error = routeError(c.routePath, reservedPaths(c.projectId, info.routes))
  if (error) {
    throw Error(error)
  }
  const source = await html(file)
  const { menus, reference } = orderedMenus(info.tree, c, key)
  const form = new FormData()
  form.append('prototype', file)
  form.append('config', JSON.stringify({ ...c, menus, menuSource: info.menuSource }))
  if (scenario() === 'submit') {
    sessionStorage.removeItem('devops-scenario')
    throw Error('提交失败，请重试')
  }
  const receipt = await createTask(form, key)
  const id = receipt.taskId
  if (!task(id)) {
    const next = fresh(c, id, file.name)
    next.analysisId = typeof receipt.analysisId === 'string' ? receipt.analysisId : ''
    if (typeof receipt.previewUrl === 'string') {
      next.analysisPreview = receipt.previewUrl
    }
    next.menuLocation =
      c.menu.position === 'first'
        ? '根菜单首项'
        : directory + ' / ' + reference + (c.menu.position === 'after' ? ' 后面' : ' 前面')
    save(next, '已提交原型')
  }
  originals.set(id, source)
  return id
}
export function tick(t: Task) {
  const now = Date.now()
  const p = t.parts.find((x) => x.status === 'run' && now - x.start > 3600)
  if (p) {
    p.status = p.fail ? 'failed' : 'preview'
    if (!p.fail) {
      p.version++
      p.live = [...p.answers]
      p.knowledge ||= '# ' + p.name + '\n' + p.description
    }
    return p.name + ' · ' + statuses[p.status]
  }
  return ''
}
