import type { SharedReading } from '../shared'
import { markdownEdition, languages, language, t } from './data'
import remarkGfm from 'remark-gfm'
import Markdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

export default function Text({
  value,
  restricted,
  reading,
}: {
  value: string
  restricted?: boolean
  reading?: SharedReading
}) {
  const canRead = (href: string) =>
    reading
      ? reading.entries.some((entry) => href === '#/journal/' + entry.id)
      : !restricted && /^#\/(?:journal|sources|umf|study|repo)\/[\w-]+$/.test(href)
  const canDownload = (href: string) =>
    /^\/api\/files\/[\w-]+$/.test(href) &&
    (reading ? reading.files.some((file) => href === '/api/files/' + file.id) : !restricted)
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
            href && canRead(href) ? (
              <a href={href}>{children}</a>
            ) : href && (/^https?:\/\//.test(href) || canDownload(href)) ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
          img: ({ alt, src }) =>
            src && typeof src === 'string' && canDownload(src) ? (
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
