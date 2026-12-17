import type { Task, Part } from './index'
import { request } from './menus'
import { readReply } from './reviewStream'
import { object } from './tree'

export async function clarify(
  task: Task,
  part: Part,
  text: string,
  update: (text: string) => void,
  signal: AbortSignal,
) {
  const path =
    '/api/tasks/' +
    encodeURIComponent(task.id) +
    '/components/' +
    encodeURIComponent(part.id) +
    '/messages'
  const data = await request(
    path,
    {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        action: text ? 'answer' : 'start',
        text,
        pageName: task.pageName,
        component: {
          id: part.id,
          name: part.name,
          description: part.description,
          dependencies: part.dependencies,
        },
        initial: part.clarification?.initial,
        initialStopped: part.clarification?.initialStopped,
        history: part.clarification?.messages ?? [],
      }),
    },
    60000,
    (response) => readReply(response, update),
  )
  if (
    !object(data) ||
    data.status === 'failed' ||
    (data.taskId !== undefined && data.taskId !== task.id) ||
    (data.componentId !== undefined && data.componentId !== part.id) ||
    typeof data.reply !== 'string' ||
    !data.reply.trim()
  ) {
    throw Error('未收到当前组件的有效回复，请重试')
  }
  return {
    reply: data.reply,
    canConfirm: typeof data.canConfirm === 'boolean' ? data.canConfirm : !!text,
  }
}
