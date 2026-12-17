import { readReply } from './reviewStream'
import { request } from './menus'
import { object, parseTree, describeTree, type SplitReview } from './tree'
import type { Task } from './index'

function endpoint(t: Task) {
  return '/api/tasks/' + encodeURIComponent(t.id)
}
export function previewAddress(address: string) {
  if (!address.trim()) {
    throw Error('缺少预览地址')
  }
  const url = new URL(address, location.origin)
  const allowed = String(import.meta.env.VITE_PREVIEW_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.origin !== location.origin && !allowed.includes(url.origin))
  ) {
    throw Error('骨架预览地址未获允许')
  }
  return url
}
export function resultTree(data: unknown) {
  if (Array.isArray(data)) {
    return parseTree(data)
  }
  if (!object(data)) {
    throw Error('未收到有效的组件树')
  }
  const raw = data.tree ?? data.groups ?? data.components
  return parseTree(object(raw) ? [raw] : raw)
}
function json(method: string, body: unknown, key: string) {
  return {
    method,
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(body),
  }
}
function answer(data: unknown) {
  const tree =
    object(data) && !('tree' in data || 'groups' in data || 'components' in data)
      ? []
      : resultTree(data)
  const reply =
    object(data) && typeof data.reply === 'string' && data.reply.trim()
      ? data.reply
      : describeTree(tree)
  if (!reply.trim()) {
    throw Error('未收到有效回复，请重试')
  }
  return { tree, reply }
}
export async function analyze(t: Task, update: (text: string) => void, signal: AbortSignal) {
  const id = t.analysisId
  const data = await request(
    endpoint(t) + (id ? '/analysis/' + encodeURIComponent(id) : '/components'),
    { cache: 'no-store', signal, headers: { Accept: 'text/event-stream, application/json' } },
    60000,
    (response) => readReply(response, update),
  )
  if (object(data)) {
    if (
      (data.taskId && data.taskId !== t.id) ||
      (id && data.analysisId && data.analysisId !== id)
    ) {
      throw Error('任务 ID 不匹配')
    }
    if (data.status === 'pending' || data.status === 'running') {
      return null
    }
    if (data.status === 'failed') {
      throw Error(object(data.error) ? String(data.error.message) : '分析失败')
    }
  }
  return {
    ...answer(data),
    previewUrl: object(data) && typeof data.previewUrl === 'string' ? data.previewUrl : undefined,
  }
}
export async function retryAnalysis(t: Task) {
  const data = await request(
    endpoint(t) + '/analysis',
    json('POST', { previousAnalysisId: t.analysisId }, crypto.randomUUID()),
    15000,
  )
  if (!object(data) || typeof data.analysisId !== 'string') {
    throw Error('未收到分析批次')
  }
  return data.analysisId
}
function context(review: SplitReview) {
  return {
    tree: review.tree.length ? review.tree : undefined,
    initial: review.initial,
    initialStopped: review.initialStopped,
    history: review.messages,
  }
}
export async function revise(
  t: Task,
  review: SplitReview,
  message: string,
  update: (text: string) => void,
  signal: AbortSignal,
) {
  const init = json(
    'POST',
    { ...context(review), message, previous: review.previous },
    crypto.randomUUID(),
  )
  const data = await request(
    endpoint(t) + '/components/messages',
    {
      ...init,
      signal,
      headers: { ...init.headers, Accept: 'text/event-stream, application/json' },
    },
    60000,
    (response) => readReply(response, update),
  )
  if (object(data) && (data.status === 'failed' || (data.taskId && data.taskId !== t.id))) {
    throw Error('调整失败，请重新发送')
  }
  return answer(data)
}
export async function generate(t: Task, review: SplitReview) {
  const data = await request(
    endpoint(t) + '/components',
    json('PUT', context(review), t.id + '-' + t.updated),
    60000,
  )
  if (
    !object(data) ||
    (data.taskId && data.taskId !== t.id) ||
    data.status === 'failed' ||
    data.status === 'pending' ||
    data.status === 'running'
  ) {
    throw Error('骨架尚未生成，请稍后重试')
  }
  const url = typeof data.previewUrl === 'string' ? data.previewUrl : t.analysisPreview
  if (!url) {
    throw Error('未返回骨架预览地址')
  }
  previewAddress(url)
  const tree = data.tree || data.groups || data.components ? resultTree(data) : review.tree
  if (!tree.length) {
    throw Error('生成结果缺少组件树，请重试')
  }
  return { previewUrl: url, tree }
}
