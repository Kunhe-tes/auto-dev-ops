import { object } from './tree'

// SSE frames may span multiple chunks, including the bytes of a Chinese character.
export async function readReply(response: Response, update: (text: string) => void) {
  const reader = response.body?.getReader()
  if (!reader) {
    throw Error('没有收到回复')
  }
  const decoder = new TextDecoder()
  let buffer = ''
  let reply = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const frames = buffer.split(/\r?\n\r?\n/)
      buffer = frames.pop() ?? ''
      if (done && buffer.trim()) {
        frames.push(buffer)
      }
      for (const frame of frames) {
        const raw = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n')
        if (!raw) {
          continue
        }
        const event: unknown = JSON.parse(raw)
        if (!object(event)) {
          throw Error('回复格式异常')
        }
        if (event.type === 'error') {
          throw Error(typeof event.message === 'string' ? event.message : '分析失败')
        }
        if (event.type === 'done') {
          return { ...event, reply }
        }
        if (event.type === 'delta' && typeof event.text === 'string') {
          reply += event.text
          update(reply)
        }
      }
      if (done) {
        throw Error('回复中断，请重试')
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }
}
