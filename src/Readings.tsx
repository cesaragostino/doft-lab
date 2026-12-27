import { lazy, Suspense } from 'react'
import { Download, FileArchive, BookOpen } from 'lucide-react'
import type { SharedReading } from '../shared'
import { fileUrl, localizedMarkdown, size, t } from './data'
import './readings.css'

const Markdown = lazy(() => import('./Markdown'))
type Document = SharedReading['entries'][number]
type FileItem = SharedReading['files'][number]

function heading(document: Document) {
  return localizedMarkdown(document.body)
    .trimStart()
    .match(/^#\s+([^\r\n]+)/)?.[1]
    ?.trim()
}

function Downloads({ files }: { files: FileItem[] }) {
  const archive = files.find((file) => /\.zip$/i.test(file.name))
  const others = files.filter((file) => file !== archive)
  if (!files.length) return null
  return (
    <div className="reading-downloads">
      {archive && (
        <a className="reading-zip" href={fileUrl(archive.id)} download={archive.name}>
          <FileArchive size={20} aria-hidden />
          <span>
            {t('Descargar paquete', 'Download package', 'Paket herunterladen')}
            <small>ZIP · {size(archive.size)}</small>
          </span>
          <Download size={16} aria-hidden />
        </a>
      )}
      {others.length > 0 && (
        <details className="reading-files">
          <summary>
            {t('Archivos individuales', 'Individual files', 'Einzeldateien')} · {others.length}
          </summary>
          {others.map((file) => (
            <a key={file.id} href={fileUrl(file.id)} download={file.name}>
              <span>{file.name}</span>
              <small>{size(file.size)}</small>
            </a>
          ))}
        </details>
      )}
    </div>
  )
}

// These documents never enter the editor state or a test's comment thread.
export function Readings({ packages, item }: { packages: SharedReading[]; item?: string }) {
  const current = packages.find((pack) => pack.entries.some((entry) => entry.id === item)) ?? packages[0]
  const selected = current.entries.find((entry) => entry.id === item) ?? current.entries[0]
  if (!selected) return null
  const title = t('Documentos', 'Documents', 'Dokumente')
  return (
    <div className="readings">
      <aside>
        <nav className="box reading-nav" aria-label={title}>
          <strong>
            <BookOpen size={16} aria-hidden />
            {title}
          </strong>
          {packages.map((pack) => (
            <div key={pack.studyId + '-' + pack.revision}>
              {pack.entries.map((entry, i) => (
                <a
                  key={entry.id}
                  href={'#/journal/' + entry.id}
                  aria-current={entry.id === selected.id ? 'page' : undefined}
                >
                  <span aria-hidden>{String(i + 1).padStart(2, '0')}</span>
                  {heading(entry) || entry.title}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <Downloads files={current.files} key={current.studyId + '-' + current.revision} />
      </aside>
      <article className="box reading-article" key={selected.id}>
        <div className="reading-mode">{t('Solo lectura', 'Read only', 'Nur Lesen')}</div>
        {!heading(selected) && <h1>{selected.title}</h1>}
        <Suspense
          fallback={
            <p aria-busy="true">
              {t('Abriendo documento…', 'Opening document…', 'Dokument wird geöffnet…')}
            </p>
          }
        >
          <Markdown value={selected.body} restricted reading={current} />
        </Suspense>
      </article>
    </div>
  )
}
