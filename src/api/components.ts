import { questions, type Part } from './index'

// Mock component service. Changes apply to the task draft, committed by save().
function facts(p: Part) {
  return p.answers.map((v, i) => '- ' + (questions[p.kind][i]?.[0] || '补充：') + v).join('\n')
}
export function summarize(p: Part) {
  return [
    p.knowledge,
    '## 本轮总结',
    facts(p),
    ...p.messages.filter((m) => m.startsWith('我：')).slice(p.answers.length),
  ].join('\n')
}
export function message(text: string) {
  return (p: Part) => {
    p.messages.push('我：' + text)
    if (p.status === 'draft') {
      p.answers.push(text)
      p.messages.push(questions[p.kind][p.answers.length]?.[0] || '已记录，可以确认需求。')
      return
    }
    const match = [/搜索/, /紧凑|标准|恢复/, /已跟进/][p.kind].test(text)
    const tuned = !/标准|恢复/.test(text)
    if (match && p.tuned !== tuned) {
      p.tuned = tuned
      p.version++
      p.accepted = 0
      p.status = 'preview'
      p.messages.push('预览已更新，请重新验收')
    } else {
      p.messages.push('已记录，本次模拟未改变预览')
    }
  }
}
export function generateSpec(p: Part) {
  const check = ['查询和重置能更新列表', '展示筛选结果并可勾选', '未勾选时按钮禁用'][p.kind]
  p.spec = [
    '# ' + p.name,
    '## 数据与联动',
    p.description,
    '## 需求',
    facts(p),
    '## 验收条件',
    check,
  ].join('\n')
  p.status = 'spec'
}
export function saveDocument(knowledge: boolean, text: string) {
  return (p: Part) => {
    if (knowledge) {
      p.knowledge = text
    } else if (p.spec !== text) {
      p.spec = text
      p.status = 'spec'
      p.accepted = 0
      p.start = 0
      p.feedback = ''
    }
  }
}
export function review(accepted: boolean) {
  return (p: Part) => {
    if (accepted) {
      p.status = 'accepted'
      p.accepted = p.version
    } else {
      p.status = 'tickets'
      p.feedback = '已退回，保留当前预览'
    }
  }
}
export function run(fail: boolean) {
  return (p: Part) => {
    p.status = 'run'
    p.start = Date.now()
    p.fail = fail
    p.feedback = ''
  }
}
