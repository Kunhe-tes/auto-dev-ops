import { useEffect, useRef, useState } from 'react'
import { clarify } from '../../../../api/clarification'
import type { Task, Part } from '../../../../api'

interface Session {
  text: string
  stream: string
  error: string
  controller?: AbortController
}
const empty: Session = { text: '', stream: '', error: '', controller: undefined }
type Apply = (id: string, label: string, mutate: (part: Part) => void) => boolean

export function useClarification(task: Task | undefined, id: string, apply: Apply) {
  const sessions = useRef(new Map<string, Session>())
  const [, render] = useState(0)
  const part = task?.parts.find((p) => p.id === id)
  const state = sessions.current.get(id) ?? empty
  function patch(values: Partial<Session>) {
    sessions.current.set(id, { ...(sessions.current.get(id) ?? empty), ...values })
    render((n) => n + 1)
  }
  function finish(text: string, reply: string, stopped: boolean, canConfirm = false) {
    const saved = apply(id, stopped ? '已停止澄清' : '需求澄清', (p) => {
      if (!text) {
        p.clarification = {
          initial: reply,
          initialStopped: stopped,
          messages: [],
          canConfirm: false,
        }
      } else {
        const chat = p.clarification ?? { initial: '', messages: [] }
        chat.messages.push({ text, reply, stopped })
        if (!stopped) {
          p.answers.push(text)
          chat.canConfirm = canConfirm
        }
        p.clarification = chat
      }
    })
    if (saved) {
      patch(empty)
    } else {
      patch({ controller: undefined, stream: '', error: '保存失败，请检查任务状态后重试' })
    }
  }
  async function send(text: string) {
    if (!task || !part || part.status !== 'draft' || sessions.current.get(id)?.controller) {
      return
    }
    const controller = new AbortController()
    patch({ controller, text, error: '', stream: '' })
    try {
      const result = await clarify(
        task,
        part,
        text,
        (stream) => {
          if (!controller.signal.aborted) {
            patch({ stream })
          }
        },
        controller.signal,
      )
      if (!controller.signal.aborted) {
        finish(text, result.reply, false, result.canConfirm)
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        patch({
          controller: undefined,
          stream: '',
          error: e instanceof Error ? e.message : '需求澄清失败',
        })
      }
    }
  }
  useEffect(() => {
    const active = sessions.current
    return () => {
      for (const session of active.values()) {
        session.controller?.abort()
      }
      active.clear()
    }
  }, [])
  useEffect(() => {
    if (
      task &&
      task.phase >= 2 &&
      task.phase < 5 &&
      part?.status === 'draft' &&
      !part.clarification &&
      !state.controller &&
      !state.error
    ) {
      void send('')
    }
  }, [task, part, id, state.controller, state.error])
  return {
    text: state.text,
    stream: state.stream,
    error: state.error,
    busy: !!state.controller,
    set: (text: string) => patch({ text }),
    send: () => void send(state.text.trim()),
    stop: () => {
      const current = sessions.current.get(id)
      if (!current?.controller) {
        return
      }
      current.controller.abort()
      finish(current.text, current.stream, true)
    },
    clear: () => {
      if (!confirm('确认清空当前组件的需求澄清对话并重新开始？')) {
        return
      }
      const saved = apply(id, '清空需求澄清', (p) => {
        p.clarification = undefined
        p.answers = []
      })
      if (saved) {
        patch(empty)
      }
    },
    hasDrafts: () => Array.from(sessions.current.values()).some((s) => s.text.trim()),
  }
}
export type Clarification = ReturnType<typeof useClarification>
