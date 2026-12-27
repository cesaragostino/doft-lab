import { markdownEdition, languages, language, t } from './data'
import remarkGfm from 'remark-gfm'
import Markdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

export default function Text({ value, restricted }: { value: string; restricted?: boolean }) {
  const edition = markdownEdition(value)
  return (
    <div className="prose" lang={edition.lang}>
      {edition.available && (
        <small className="edition-note" lang={language}>
          {t('Texto disponible en ', 'Text available in ', 'Text verfügbar auf ')}
          {edition.available.map((lang) => languages[lang]).join(' · ')}
        </small>
      )}
      <Markdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[[rehypeKatex, { trust: false, maxExpand: 500, maxSize: 12 }]]}
        components={{
          a: ({ children, href }) =>
            !restricted && href && /^#\/(?:journal|sources|umf|study|repo)\/[\w-]+$/.test(href) ? (
              <a href={href}>{children}</a>
            ) : href &&
              (!restricted || !href.startsWith('/api/')) &&
              /^(https?:\/\/|\/api\/files\/[\w-]+$)/.test(href) ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
          img: ({ alt, src }) =>
            !restricted && src && typeof src === 'string' && /^\/api\/files\/[\w-]+$/.test(src) ? (
              <img alt={alt || ''} src={src} />
            ) : (
              <>{alt}</>
            ),
        }}
      >
        {edition.text}
      </Markdown>
    </div>
  )
}
