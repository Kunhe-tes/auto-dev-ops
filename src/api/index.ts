export const mock = import.meta.env.DEV && import.meta.env.VITE_DEVOPS_MOCK !== 'false'
export const phases = ['上传原型', '组件拆分', '骨架布局', '组件开发', '整页验收', '已完成']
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
export const questions = [
  [
    ['关键词如何匹配？', '模糊匹配', '精确匹配'],
    ['修改条件后如何处理页码？', '回到第一页', '保留页码'],
  ],
  [
    ['每页显示多少条？', '10 条', '20 条'],
    ['无结果时如何提示？', '显示重置入口', '仅提示无结果'],
  ],
  [
    ['选择范围？', '仅当前页', '跨页保留'],
    ['批量处理需要确认吗？', '二次确认', '直接处理'],
  ],
]
export interface Menu {
  id: string
  name: string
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
  dep: string
  status: keyof typeof statuses
  version: number
  accepted: number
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
  fileName: string
  phase: number
  updated: number
  analysis: number
  layout: string
  parts: Part[]
  event: string
  locked: Record<string, number>
  error: string
  previewUrl: string
}
const key = 'auto-dev-ops:p1:tasks:v1'

export const originals = new Map<string, string>()
export function scenario() {
  return sessionStorage.getItem('devops-scenario')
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
    layout: 'stack',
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
    /^[a-z0-9-]+$/i.test(t.id) &&
    typeof t.event === 'string' &&
    typeof t.error === 'string' &&
    Number.isFinite(t.analysis) &&
    Array.isArray(t.parts) &&
    t.parts.every(
      (p) =>
        p &&
        typeof p.description === 'string' &&
        typeof p.feedback === 'string' &&
        Number.isFinite(p.start) &&
        Number.isInteger(p.accepted),
    ) &&
    Number.isFinite(t.updated) &&
    Number.isInteger(t.phase) &&
    !!phases[t.phase] &&
    t.parts.length === 3 &&
    new Set(t.parts.map((p) => p.id)).size === 3 &&
    t.parts.every(
      (p) =>
        p.kind >= 0 &&
        p.kind < 3 &&
        Number.isInteger(p.kind) &&
        p.id === 'frb'[p.kind] &&
        p.dep === ['', 'f', 'r'][p.kind] &&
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
function read(): Task[] {
  if (!mock) {
    return []
  }
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const items = JSON.parse(raw)
      if (Array.isArray(items)) {
        return items
          .filter(valid)
          .map((t) => ({ ...t, previewUrl: import.meta.env.BASE_URL + 'mock-preview/' + t.id }))
      }
    }
  } catch {
    return []
  }
  const samples = ['客户管理', '订单中心', '数据概览'].map((pageName, i) => {
    const t = fresh(
      {
        pageName,
        projectId: 'p1',
        routePath: ['/customers', '/orders', '/overview'][i],
        menu: { name: pageName, parentId: null, referenceMenuId: 'home', position: 'after' },
      },
      'demo' + i,
      pageName + '.html',
    )
    t.updated -= [720000, 10800000, 86400000][i]
    t.phase = [3, 2, 5][i]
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
  if (t.phase === 3 || t.phase === 4) {
    t.phase = t.parts.every((p) => p.status === 'accepted' && p.accepted === p.version) ? 4 : 3
  }
  t.event = event
  t.updated = Math.max(Date.now(), t.updated + 1)
  persist([t, ...all.filter((x) => x.id !== t.id)])
}
const wait = () => new Promise((r) => setTimeout(r, 350))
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
  if (!mock) {
    throw Error('外部平台尚未接入，请在开发环境开启 Mock')
  }
  await wait()
  const menus: Menu[] = [
    { name: 'Home', id: 'home', children: [] },
    {
      name: '系统管理',
      id: 'system',
      children: ['用户管理', '角色管理'].map((name, i) => ({
        name,
        id: 'child' + i,
        children: [],
      })),
    },
  ]
  const [tree, routes] = await Promise.all([
    wait().then(() => (scenario() === 'empty' ? [] : menus)),
    wait().then(() => [...projectRoutes]),
  ])
  if (scenario() === 'project') {
    throw Error('菜单加载失败')
  }
  return { id: 'p1', name: 'auto-dev-ops', tree, routes }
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
export async function submit(form: FormData, id: string) {
  const f = form.get('prototype'),
    c: Config = JSON.parse(String(form.get('config')))
  if (
    !mock ||
    !(f instanceof File) ||
    c?.projectId !== 'p1' ||
    typeof c.pageName !== 'string' ||
    typeof c.routePath !== 'string' ||
    typeof c.menu?.name !== 'string' ||
    !['first', 'before', 'after'].includes(c.menu.position) ||
    !c.pageName ||
    !c.menu.name ||
    !c.routePath.startsWith('/')
  ) {
    throw Error('页面信息不完整')
  }
  const source = await html(f)
  await wait()
  if (scenario() === 'submit') {
    sessionStorage.removeItem('devops-scenario')
    throw Error('提交失败，请重试')
  }
  if (!task(id)) {
    const error = routeError(c.routePath, reservedPaths(c.projectId, projectRoutes))
    if (error) {
      throw Error(error)
    }
    save(fresh(c, id, f.name), '已提交原型')
  }
  originals.set(id, source)
  return id
}
export function tick(t: Task) {
  const now = Date.now()
  if (t.phase === 0 && !t.error && now - t.analysis > 1500 && scenario() !== 'timeout') {
    if (['analysis', 'tree'].includes(scenario() || '')) {
      t.error = scenario() === 'tree' ? '组件树为空' : '分析失败'
    } else {
      t.phase = 1
    }
    return t.error || '分析完成'
  }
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
