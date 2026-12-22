import { localizedMarkdown } from './data'
import remarkGfm from 'remark-gfm'
import Markdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

export default function Text({ value }: { value: string }) {
  return (
    <div className="prose">
      <Markdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[[rehypeKatex, { trust: false, maxExpand: 500, maxSize: 12 }]]}
        components={{
          a: ({ children, href }) =>
            href && /^#\/(?:journal|sources|umf|study|repo)\/[\w-]+$/.test(href) ? (
              <a href={href}>{children}</a>
            ) : href && /^(https?:\/\/|\/api\/files\/[\w-]+$)/.test(href) ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
          img: ({ alt, src }) =>
            src && typeof src === 'string' && /^\/api\/files\/[\w-]+$/.test(src) ? (
              <img alt={alt || ''} src={src} />
            ) : (
              <>{alt}</>
            ),
        }}
      >
        {localizedMarkdown(value)}
      </Markdown>
    </div>
  )
}
