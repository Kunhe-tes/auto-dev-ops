import type { Part } from './index'

export interface TreeNode {
  id: string
  name: string
  componentName?: string
  description: string
  dependencies: string[]
  children: TreeNode[]
  kind: number
}
export type Tree = TreeNode[]
export interface Conversation {
  initial?: string
  initialStopped?: boolean
  messages: { text: string; reply: string; stopped?: boolean }[]
}
export interface SplitReview extends Conversation {
  tree: Tree
  previous?: Tree
}
export function object(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

export function leaves(tree: Tree): Tree {
  return tree.flatMap((node) => (node.children.length ? leaves(node.children) : [node]))
}

export function parseTree(input: unknown): Tree {
  const ids = new Set<string>()
  function parse(value: unknown, depth: number): Tree {
    if (!Array.isArray(value) || depth > 32) {
      throw Error('组件树格式不正确')
    }
    return value.map((n: unknown) => {
      if (
        !object(n) ||
        typeof n.id !== 'string' ||
        !n.id.trim() ||
        ids.has(n.id) ||
        typeof n.name !== 'string' ||
        !n.name.trim()
      ) {
        throw Error('组件名称或 ID 无效，请检查拆分结果')
      }
      ids.add(n.id)
      const deps = n.dependencies ?? []
      if (!Array.isArray(deps) || !deps.every((d) => typeof d === 'string')) {
        throw Error('依赖格式错误')
      }
      const children = parse(n.children ?? n.items ?? [], depth + 1)
      if (n.items !== undefined && !children.length) {
        throw Error('组件分组为空')
      }
      const fields = { ...n }
      delete fields.items
      return {
        ...fields,
        id: n.id,
        name: n.name.trim(),
        componentName:
          typeof n.componentName === 'string' ? n.componentName.trim() || undefined : undefined,
        description: typeof n.description === 'string' ? n.description : '',
        dependencies: deps,
        kind: typeof n.kind === 'number' && [0, 1, 2].includes(n.kind) ? n.kind : 3,
        children,
      }
    })
  }
  const tree = parse(input, 0)
  const nodes = leaves(tree)
  if (!nodes.length) {
    throw Error('组件树为空')
  }
  const pending = new Map(nodes.map((n) => [n.id, n.dependencies]))
  const seen = new Set<string>()
  function visit(id: string) {
    if (seen.has(id)) {
      throw Error('组件间存在循环依赖')
    }
    const deps = pending.get(id)
    if (!deps) {
      throw Error('缺少前置组件')
    }
    seen.add(id)
    for (const dep of deps) {
      visit(dep)
    }
    seen.delete(id)
    pending.set(id, [])
  }
  for (const id of pending.keys()) {
    visit(id)
  }
  return tree
}
export function components(tree: Tree): Part[] {
  return leaves(tree).map(({ id, name, kind, description, dependencies }) => ({
    id,
    name,
    kind,
    description,
    dependencies,
    dep: dependencies[0] ?? '',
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
}
export function legacyTree(parts: Part[]): Tree {
  return ['筛选与查询', '结果操作']
    .map((name, i) => ({
      id: 'group' + i,
      name,
      kind: 3,
      description: '',
      dependencies: [],
      children: parts
        .filter((p) => Number(p.kind === 2) === i)
        .map((p) => ({
          id: p.id,
          name: p.name,
          kind: p.kind,
          description: p.description,
          dependencies: p.dep ? [p.dep] : [],
          children: [],
        })),
    }))
    .filter((g) => g.children.length)
}
export function reorder(nodes: Tree, id: string, delta: number): boolean {
  const i = nodes.findIndex((n) => n.id === id)
  if (i < 0) {
    return nodes.some((n) => reorder(n.children, id, delta))
  }
  if (!nodes[i + delta]) {
    return false
  }
  const [node] = nodes.splice(i, 1)
  nodes.splice(i + delta, 0, node)
  return true
}
export function findNode(tree: Tree, id: string): TreeNode | undefined {
  for (const n of tree) {
    if (n.id === id) {
      return n
    }
    const sub = findNode(n.children, id)
    if (sub) {
      return sub
    }
  }
}

// Legacy responses and saved demos may only contain structured data.
export function describeTree(tree: Tree, indent = ''): string {
  return tree
    .map((n) => {
      const legacy =
        'frb'[n.kind] === n.id
          ? ['CustomerFilters', 'ResultTable', 'BatchActions'][n.kind]
          : undefined
      const name = [n.componentName || legacy, n.name].filter(Boolean).join(' ')
      return (
        indent +
        '- ' +
        name +
        (n.children.length ? '\n' + describeTree(n.children, indent + '    ') : '')
      )
    })
    .join('\n')
}
