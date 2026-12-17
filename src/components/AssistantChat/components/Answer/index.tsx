import { memo } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import './index.less'

interface Props {
  text: string
  streaming?: boolean
}

const components: Components = {
  a: ({ href, children }) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  img: ({ alt }) => <>{alt}</>,
  table: ({ children }) => (
    <div className="tableScroll">
      <table>{children}</table>
    </div>
  ),
}

// Only the current answer changes while chunks arrive.
export default memo(function Answer({ text, streaming }: Props) {
  return (
    <div className={streaming ? 'chatAnswer streaming' : 'chatAnswer'}>
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </Markdown>
    </div>
  )
})
