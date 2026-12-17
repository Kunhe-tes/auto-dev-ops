import type { ServerResponse } from 'node:http'
import type { Connect } from 'vite'
import { randomUUID } from 'node:crypto'
import { parseTree, describeTree, leaves, reorder, type Tree, type TreeNode } from '../src/api/tree'

const groups = [
  {
    id: 'query',
    name: '筛选与查询',
    items: [
      {
        id: 'f',
        name: '筛选条件',
        componentName: 'CustomerFilters',
        kind: 0,
        description: '设置查询关键词与客户状态',
      },
      {
        id: 'r',
        name: '结果列表',
        componentName: 'ResultTable',
        kind: 1,
        description: '展示查询结果，管理勾选状态',
        dependencies: ['f'],
      },
    ],
  },
  {
    id: 'actions',
    name: '结果操作',
    items: [
      {
        id: 'b',
        name: '批量操作',
        componentName: 'BatchActions',
        kind: 2,
        description: '对选中的客户执行批量操作',
        dependencies: ['r'],
      },
    ],
  },
]

function adjust(tree: Tree, raw: string) {
  const text = raw
    .replace(/[「」“”"'『』]/g, '')
    .trim()
    .replace(/[。！]$/, '')
  const nodes = leaves(tree)
  const usedNames = new Set(nodes.map((node) => node.componentName))
  let sequence = 1
  function namesFor(value: string) {
    const pair = value.match(/^([A-Z][a-zA-Z0-9]*)\s+(.+)$/)
    if (pair) {
      usedNames.add(pair[1])
      return { componentName: pair[1], name: pair[2] }
    }
    while (usedNames.has('PageSection' + sequence)) {
      sequence++
    }
    return { componentName: 'PageSection' + sequence++, name: value }
  }
  const subject = text.split(/改名为|改为|改成|重命名为|更名为|新增|添加|拆分为|拆成/)[0]
  const target =
    nodes
      .filter(
        (n) => subject.includes(n.name) || (n.componentName && subject.includes(n.componentName)),
      )
      .sort((a, b) => b.name.length - a.name.length)[0] ??
    (nodes.length === 1 || /^(添加|新增)/.test(text) ? nodes[0] : undefined)
  if (!target) {
    return '请告诉我要调整的组件名称，例如“把' + nodes[0].name + '改名为搜索栏”。'
  }
  const parent = (group: Tree): Tree | undefined =>
    group.includes(target) ? group : group.map((n) => parent(n.children)).find(Boolean)
  const siblings = parent(tree)!
  const index = siblings.indexOf(target)
  const rename = text.match(/(?:改名为|改为|改成|重命名为|更名为)\s*(.+)$/)
  const add = text.match(/(?:增加|新增|添加|加入|插入)(?:一个)?(?:组件)?\s*(.+?)(?:组件)?$/)
  const directions = text.match(/上移|下移|移到最前|移到最后|置顶|置底/)
  const split = text.match(/(?:拆分为|拆分成|拆成|拆为)\s*(.+)$/)
  if (split) {
    const names = split[1]
      .split(/[、,，和与]/)
      .map((v) => v.trim())
      .filter(Boolean)
    if (names.length < 2) {
      throw Error('请提供至少两个组件名称，用顿号分隔')
    }
    const children = names.map((name) => ({
      id: randomUUID(),
      ...namesFor(name),
      description: '由' + target.name + '拆分',
      kind: 3,
      dependencies: target.dependencies,
      children: [],
    }))
    siblings.splice(index, 1, ...children)
    for (const n of nodes) {
      n.dependencies = n.dependencies.flatMap((id) =>
        id === target.id ? children.map((child) => child.id) : [id],
      )
    }
    return '已将「' + target.name + '」拆分为' + names.join('、') + '，并更新相关依赖。'
  }
  if (rename) {
    const before = target.name
    target.name = rename[1].trim()
    return '已将「' + before + '」改为「' + target.name + '」。'
  }
  if (add) {
    const name = add[1].trim()
    const node: TreeNode = {
      id: randomUUID(),
      ...namesFor(name),
      description: '新增页面组件',
      dependencies: [],
      kind: 3,
      children: [],
    }
    siblings.splice(index + (/前面|之前|前添加/.test(text) ? 0 : 1), 0, node)
    return '已添加「' + name + '」，现有 ' + leaves(tree).length + ' 个组件。'
  }
  if (/删除|移除|去掉/.test(text)) {
    if (
      !text.includes(target.name) &&
      !(target.componentName && text.includes(target.componentName)) &&
      !/^(删除|移除|去掉)(当前|这个|选中的)?(组件)?$/.test(text)
    ) {
      return '未找到要删除的组件，请先选中它，再发送“删除当前组件”。'
    }
    if (nodes.length === 1) {
      throw Error('至少保留一个组件')
    }
    siblings.splice(index, 1)
    for (const n of nodes) {
      n.dependencies = n.dependencies.filter((id) => id !== target.id)
    }
    function clean(group: Tree) {
      for (const n of [...group]) {
        if (n.children === siblings && !siblings.length) {
          group.splice(group.indexOf(n), 1)
        } else if (n.children.length) {
          clean(n.children)
          if (!n.children.length) {
            group.splice(group.indexOf(n), 1)
          }
        }
      }
    }
    clean(tree)
    return '已移除「' + target.name + '」及对它的依赖。'
  }
  if (directions) {
    const delta = /上移/.test(text)
      ? -1
      : /下移/.test(text)
      ? 1
      : /置顶|最前/.test(text)
      ? -index
      : siblings.length - index - 1
    return delta && reorder(tree, target.id, delta)
      ? '已调整「' + target.name + '」的顺序。'
      : '已经在分组边界，顺序未变。'
  }
  return '模拟环境支持拆分、改名、新增、删除和组内排序。请在消息中写明组件名称。'
}

async function stream(
  res: ServerResponse,
  taskId: string,
  tree: Tree | undefined,
  reply: string,
  metadata: { componentId: string; canConfirm: boolean } | undefined = undefined,
) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  })
  for (const text of reply.match(/.{1,4}/gsu) ?? []) {
    if (res.destroyed) {
      return
    }
    res.write('data: ' + JSON.stringify({ type: 'delta', text }) + '\n\n')
    await new Promise((resolve) => setTimeout(resolve, 45))
  }
  res.end('data: ' + JSON.stringify({ type: 'done', taskId, tree, ...metadata }) + '\n\n')
}
export function reviewMock(base: string): Connect.NextHandleFunction {
  return async (req, res, next) => {
    const match = req.url?.match(
      /^\/([-\w]+)\/(analysis(?:\/[-\w]+)?|components(?:\/(?:[^/]+\/)?messages)?)$/,
    )
    if (!match) {
      return next()
    }
    const [, taskId, action] = match
    res.setHeader('Content-Type', 'application/json')
    try {
      if (req.method === 'GET') {
        await new Promise((resolve) => setTimeout(resolve, 500))
        const tree = parseTree(groups)
        await stream(
          res,
          taskId,
          tree,
          '### 页面拆分方案\n\n根据原型，建议将页面分为**筛选与查询**、**结果操作**两个区域。\n\n' +
            describeTree(tree) +
            '\n\n可以直接告诉我想调整的组件和改法，例如“把结果列表改名为客户列表”。',
        )
        return
      }
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
      }
      if (action === 'analysis') {
        res.end(JSON.stringify({ analysisId: randomUUID() }))
        return
      }
      const body = JSON.parse(raw)
      const componentPath = action.match(/^components\/([^/]+)\/messages$/)
      if (componentPath) {
        const componentId = decodeURIComponent(componentPath[1])
        const { component, action: mode, text, history } = body
        if (component.id !== componentId || typeof text !== 'string' || !Array.isArray(history)) {
          throw Error('组件对话请求无效')
        }
        const context = component.description || body.pageName + '页面中的' + component.name
        const previous = history
          .filter((turn: { stopped?: boolean }) => !turn.stopped)
          .map((turn: { text: string }) => turn.text)
        const reply =
          mode === 'start'
            ? '**' +
              component.name +
              '** · ' +
              context +
              '\n\n你希望用户在这里完成什么操作？可以直接描述使用场景、交互规则和预期结果。'
            : '### ' +
              component.name +
              ' · 需求梳理\n\n' +
              [...previous, text].map((value) => '- ' + value).join('\n') +
              '\n\n还有需要补充的边界情况吗？如果当前需求已完整，可以直接生成规格。'
        await stream(res, taskId, undefined, reply, { componentId, canConfirm: mode === 'answer' })
        return
      }
      const tree = parseTree(body.tree ?? (body.initialStopped ? groups : undefined))
      if (action === 'components/messages') {
        const undo = /^撤销(?:上一次|上次)?(?:修改|操作)?[。！]?$/.test(body.message)
        const updated = undo && body.previous ? parseTree(body.previous) : tree
        const reply = undo
          ? body.previous
            ? '已恢复上一次的拆分方案。'
            : '暂无可撤销的修改。'
          : /^继续(生成|分析)?[。！]?$/.test(body.message)
          ? '当前拆分方案如下。'
          : adjust(tree, body.message)
        await stream(res, taskId, updated, reply + '\n\n' + describeTree(updated))
      } else {
        res.end(JSON.stringify({ previewUrl: base + 'mock-preview/' + taskId }))
      }
    } catch (e) {
      res.statusCode = 422
      res.end(JSON.stringify({ error: { message: String(e) } }))
    }
  }
}
