import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Code2,
  Database,
  Download,
  File,
  FileArchive,
  FileText,
  FolderGit2,
  Image as Picture,
  Link2,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { type Attachment, validImageHeader } from '../shared'
import { checksum, verifyAttachment } from '../archive'
import { readPackage, type PackageMember } from './packageReader'
import { type Lab, Empty, isImage } from './components'
import { language, t, norm, size, save, fileUrl } from './data'
import DataTable from './DataTable'
import './repository.css'

type Item = PackageMember & { key: string }
type Group = 'image' | 'data' | 'code' | 'docs'
const groups: Group[] = ['image', 'data', 'code', 'docs']
const groupLabel = (g: Group) =>
  ({
    image: t('Figuras', 'Figures', 'Abbildungen'),
    data: t('Datos', 'Data', 'Daten'),
    code: t('Código', 'Code', 'Code'),
    docs: t('Documentos', 'Documents', 'Dokumente'),
  })[g]
const icon = { image: Picture, data: Database, code: Code2, docs: FileText }
const fileName = (path: string) => path.split('/').at(-1)!
const ext = (path: string) => fileName(path).split('.').at(-1)!.toLowerCase()
function group(path: string): Group {
  if (isImage(path)) return 'image'
  if (/\.(csv|json|tsv|npz|npy|parquet)$/i.test(path)) return 'data'
  if (
    /\.(py|r|ipynb|jl|rs|ts|tsx|js|mjs|c|cpp|cc|h|go|sql|sh|m|java|f90|toml|yaml|yml|css)$/i.test(path)
  )
    return 'code'
  return 'docs'
}
function fetchFile(file: Attachment, signal?: AbortSignal) {
  return fetch(fileUrl(file.id), {
    signal,
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
  }).then(async (res) => {
    if (!res.ok || !res.headers.has('content-disposition')) throw new Error('file')
    const blob = await res.blob()
    await verifyAttachment(file, blob)
    return blob
  })
}

type Bundle = { items: Item[]; digest?: string }
function Package({ file, base, item }: { file: Attachment; base: string; item?: string }) {
  const [bundle, load] = useState<Bundle | null>()
  const [retry, reload] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    load(undefined)
    fetchFile(file, c.signal)
      .then((blob) => readPackage(blob, c.signal))
      .then(({ members, digest }) => {
        if (!c.signal.aborted)
          load({ items: members.map((m) => ({ ...m, key: encodeURIComponent(m.path) })), digest })
      })
      .catch(() => {
        if (!c.signal.aborted) load(null)
      })
    return () => c.abort()
  }, [file.id, file.size, retry])
  if (bundle === undefined)
    return (
      <div role="status" className="box pad">
        {t('Leyendo el índice del ZIP…', 'Reading ZIP contents…', 'ZIP-Inhalt wird geladen…')}
      </div>
    )
  if (!bundle)
    return (
      <div className="box">
        <Empty
          action={t('Reintentar', 'Try again', 'Erneut versuchen')}
          onAction={() => reload(retry + 1)}
        >
          {t(
            'No se pudo abrir este ZIP. Revisá la sesión, el tamaño y el formato del archivo.',
            'Cannot open this ZIP. Check the session, file size and format.',
            'ZIP kann nicht geöffnet werden. Sitzung, Größe und Format prüfen.',
          )}
        </Empty>
      </div>
    )
  return <BrowserView bundle={bundle} base={base} item={item} />
}

function PlainFiles({ files, base, item }: { files: Attachment[]; base: string; item?: string }) {
  const bundle = useMemo(
    () => ({
      items: files.map((f) => ({
        key: f.id,
        path: f.name,
        size: f.size,
        read: (signal?: AbortSignal) => fetchFile(f, signal),
      })),
    }),
    [files],
  )
  return <BrowserView bundle={bundle} base={base} item={item} />
}

export default function Repository({
  lab,
  studyId,
  source,
  item,
}: {
  lab: Lab
  studyId?: string
  source?: string
  item?: string
}) {
  const studies = lab.studies.filter((st) => lab.data.files.some((f) => f.studyId === st.id))
  const study = studyId ? studies.find((st) => st.id === studyId) : studies[0]
  const files = useMemo(
    () => lab.data.files.filter((f) => f.studyId === study?.id),
    [lab.data.files, study?.id],
  )
  const packs = files.filter((f) => /\.zip$/i.test(f.name))
  const chosen = source ? packs.find((f) => f.id === source) : packs[0]
  const stLink = '#/repo/' + study?.id
  const base = stLink + '/' + (chosen?.id ?? '-')
  if (!study || (source && source !== '-' && !chosen))
    return (
      <div className="box">
        <Empty
          action={t('Ver archivos', 'View files', 'Dateien ansehen')}
          onAction={() => lab.go('/files')}
        >
          {t(
            'No hay archivos en esta selección.',
            'No files in this selection.',
            'Keine Dateien in dieser Auswahl.',
          )}
        </Empty>
      </div>
    )
  const title = t('Repositorio del estudio', 'Study repository', 'Studienrepository')
  const standalone = t('Adjuntos del estudio', 'Study attachments', 'Studienanhänge')
  return (
    <section className="repository" aria-label={title}>
      <div className="repo-crumbs">
        <a href={'#/study/' + study.id}>
          <BookOpen size={15} />
          {lab.label('title', study.title)}
        </a>
        <ChevronRight size={14} />
        <span>{t('Repositorio', 'Repository', 'Repository')}</span>
      </div>
      <div className="repo-bar">
        <div className="repo-head">
          <h1>{title}</h1>
          <div className="repo-context">
            {!!study.topic && <span>{lab.label('topic', study.topic)}</span>}
            <a href={'#/sources/' + study.id}>
              {t('Fuentes', 'Sources', 'Quellen')} <ArrowUpRight size={14} />
            </a>
            <a href={'#/study/' + study.id + '/journal'}>
              {t('Bitácora', 'Journal', 'Laborbuch')} <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
        <div className="repo-control">
          {studies.length > 1 && (
            <select
              aria-label={t('Estudio', 'Study', 'Studie')}
              value={study.id}
              onChange={(e) => lab.go('/repo/' + e.target.value)}
            >
              {studies.map((s) => (
                <option value={s.id} key={s.id}>
                  {lab.label('title', s.title)}
                </option>
              ))}
            </select>
          )}
          {packs.length > 0 && (
            <label className="repo-picker">
              <FileArchive size={17} />
              <select
                aria-label={t('Paquete', 'Package', 'Paket')}
                value={chosen?.id ?? '-'}
                onChange={(e) => lab.go('/repo/' + study.id + '/' + e.target.value)}
              >
                {packs.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
                <option value="-">{standalone}</option>
              </select>
            </label>
          )}
          {chosen ? (
            <a className="secondary" href={fileUrl(chosen.id)} download={chosen.name}>
              <Download size={16} />
              {t('ZIP completo', 'Full ZIP', 'Ganzes ZIP')} · {size(chosen.size)}
            </a>
          ) : (
            <a className="secondary" href={'#/study/' + study.id + '/files'}>
              {standalone}
            </a>
          )}
        </div>
      </div>
      {chosen ? (
        <Package key={base} file={chosen} base={base} item={item} />
      ) : (
        <PlainFiles key={base} files={files} base={base} item={item} />
      )}
    </section>
  )
}

function BrowserView({ bundle, base, item }: { bundle: Bundle; base: string; item?: string }) {
  const { items, digest } = bundle
  const [query, search] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const index = useMemo(
    () =>
      items
        .map((f) => ({ ...f, kind: group(f.path), name: fileName(f.path) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [items],
  )
  const byGroup = groups
    .map((g) => ({ g, items: index.filter((f) => f.kind === g) }))
    .filter((r) => r.items.length)
  const pick = (members: Item[]) =>
    members.find((m) => (language === 'de' ? /\.de\./i.test(m.path) : !/\.(de|en)\./i.test(m.path))) ??
    members[0]
  const selected = item ? index.find((m) => m.key === item) : pick(byGroup[0].items)
  const selectedGroup = selected ? group(selected.path) : undefined
  const href = (x: Item) => base + '/' + x.key
  const filtered = norm(query)
    ? index.filter((x) => norm(x.path).includes(norm(query)))
    : index.filter((x) => x.kind === selectedGroup)
  useEffect(() => {
    const focus = list.current?.querySelector<HTMLElement>('[aria-current="true"]')
    const box = list.current
    if (box && focus) box.scrollTop = focus.offsetTop - box.clientHeight / 2
  }, [selected?.key, query])
  return (
    <>
      <nav className="repo-groups" aria-label={t('Tipos de archivo', 'File types', 'Dateitypen')}>
        {byGroup.map(({ g, items: members }) => {
          const Icon = icon[g]
          return (
            <a
              key={g}
              href={href(pick(members))}
              aria-current={selectedGroup === g && !norm(query) ? 'page' : undefined}
              onClick={() => search('')}
            >
              <Icon size={17} />
              <span>{groupLabel(g)}</span>
              <small>{members.length}</small>
            </a>
          )
        })}
      </nav>
      <div className="repo-grid">
        <aside className="box repo-index">
          <label>
            <Search size={16} />
            <input
              type="search"
              aria-label={t('Buscar archivos', 'Search files', 'Dateien suchen')}
              placeholder={t(
                'Buscar en todo el paquete',
                'Search all files',
                'Alle Dateien durchsuchen',
              )}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div ref={list} className="repo-files">
            {!filtered.length && <small>{t('Sin coincidencias', 'No matches', 'Keine Treffer')}</small>}
            {filtered.map((x) => {
              const Icon = icon[x.kind]
              const parts = x.path.split('/')
              return (
                <a
                  key={x.key}
                  title={x.path}
                  aria-current={x.key === selected?.key ? 'true' : undefined}
                  href={href(x)}
                >
                  <Icon size={16} />
                  <span>
                    <b>{x.name}</b>
                    <small>
                      {parts.length > 2 ? parts.at(-2) + ' · ' : ''}
                      {size(x.size)}
                    </small>
                  </span>
                </a>
              )
            })}
          </div>
          <div className="repo-index-info">
            <FolderGit2 size={16} />
            {items.length} {t('archivos', 'files', 'Dateien')}
          </div>
        </aside>
        <div className="repo-right">
          {selected ? (
            <Preview key={selected.key} member={selected} url={href(selected)} />
          ) : (
            <div className="box">
              <Empty
                action={t('Volver al índice', 'Back to index', 'Zum Verzeichnis')}
                onAction={() => {
                  location.hash = base
                }}
              >
                {t('No se encontró el archivo.', 'File not found.', 'Datei nicht gefunden.')}
              </Empty>
            </div>
          )}
          {digest && (
            <details className="repo-digest">
              <summary>
                {t('Huella del paquete', 'Package digest', 'Prüfsumme des Pakets')} · SHA-256
              </summary>
              <code>{digest}</code>
            </details>
          )}
        </div>
      </div>
    </>
  )
}

type PreviewData = { blob: Blob; hash: string; image?: string; text?: string }
function Preview({ member, url }: { member: Item; url: string }) {
  const [value, set] = useState<PreviewData | null>()
  const [retry, reload] = useState(0)
  const [copied, copy] = useState(false)
  const [zoom, enlarge] = useState(false)
  const name = fileName(member.path)
  const type = ext(name)
  const Icon = icon[group(name)]
  useEffect(() => {
    const c = new AbortController()
    let image: string | undefined
    set(undefined)
    const open = async () => {
      const blob = await member.read(c.signal)
      const hash = await checksum(blob)
      let text: string | undefined
      if (isImage(name)) {
        if (!validImageHeader(type, new Uint8Array(await blob.slice(0, 12).arrayBuffer())))
          throw new Error('image')
        c.signal.throwIfAborted()
        image = URL.createObjectURL(
          blob.slice(0, blob.size, 'image/' + (type === 'jpg' ? 'jpeg' : type)),
        )
      } else if (
        blob.size <= 2 * 1024 ** 2 &&
        (group(name) === 'code' || /^(csv|json|txt|md|html?|tsv|tex|log)$/i.test(type))
      ) {
        try {
          const decoded = new TextDecoder('utf-8', { fatal: true }).decode(await blob.arrayBuffer())
          if (type === 'csv' || decoded.split('\n', 100001).length <= 100000) text = decoded
        } catch {
          /* Binary data remains downloadable. */
        }
      }
      if (!c.signal.aborted) set({ blob, hash, image, text })
    }
    open().catch(() => {
      if (!c.signal.aborted) set(null)
    })
    return () => {
      c.abort()
      if (image) URL.revokeObjectURL(image)
    }
  }, [member, retry, name, type])
  function copyLink() {
    const link = new URL(url, location.href).href
    if (!navigator.clipboard) {
      window.prompt(t('Enlace', 'Link', 'Link'), link)
      return
    }
    navigator.clipboard
      .writeText(link)
      .then(() => {
        copy(true)
        setTimeout(() => copy(false), 1600)
      })
      .catch(() => window.prompt(t('Enlace', 'Link', 'Link'), link))
  }
  const link = t('Copiar enlace privado', 'Copy private link', 'Privaten Link kopieren')
  const Zoom = zoom ? ZoomOut : ZoomIn
  return (
    <article className="repo-preview box">
      <div className="repo-title">
        <div>
          <h2>
            <Icon size={18} />
            <span>{name}</span>
          </h2>
          {member.path !== name && <small>{member.path.slice(0, -name.length)}</small>}
        </div>
        <div className="repo-buttons">
          {value?.image && (
            <button
              className="icon"
              aria-label={
                zoom ? t('Reducir', 'Zoom out', 'Verkleinern') : t('Ampliar', 'Zoom in', 'Vergrößern')
              }
              onClick={() => enlarge(!zoom)}
            >
              <Zoom size={17} />
            </button>
          )}
          <button className="icon" title={link} aria-label={link} onClick={copyLink}>
            {copied ? <Check size={17} /> : <Link2 size={17} />}
          </button>
          {value && (
            <button className="secondary" onClick={() => save(name, value.blob)}>
              <Download size={16} />
              {t('Descargar', 'Download', 'Herunterladen')}
            </button>
          )}
        </div>
      </div>
      {value === undefined ? (
        <p className="pad" role="status">
          {t('Leyendo archivo…', 'Reading file…', 'Datei wird geladen…')}
        </p>
      ) : !value ? (
        <Empty action={t('Reintentar', 'Retry', 'Erneut versuchen')} onAction={() => reload(retry + 1)}>
          {t(
            'No se pudo leer el archivo.',
            'Cannot read this file.',
            'Datei konnte nicht gelesen werden.',
          )}
        </Empty>
      ) : value.image ? (
        <div className={'repo-picture' + (zoom ? ' expanded' : '')}>
          <img src={value.image} alt={name} onError={() => set(null)} />
        </div>
      ) : value.text === undefined ? (
        <div className="repo-unavailable pad">
          <File />
          <p>
            {t(
              'Vista previa no disponible. Podés descargar el original.',
              'Preview unavailable. Download the original file.',
              'Keine Vorschau verfügbar. Die Originaldatei kann heruntergeladen werden.',
            )}
          </p>
        </div>
      ) : type === 'csv' ? (
        <DataTable text={value.text} />
      ) : (
        <Source text={value.text} type={type} />
      )}
      {value && (
        <footer>
          <span>
            {type.toUpperCase()} · {size(member.size)}
          </span>
          <details>
            <summary>SHA-256 · {value.hash.slice(0, 12)}…</summary>
            <code>{value.hash}</code>
          </details>
        </footer>
      )}
    </article>
  )
}

function Source({ text, type }: { text: string; type: string }) {
  const code = group('x.' + type) === 'code' || /^html?$/.test(type)
  const [query, search] = useState('')
  // Show numeric tokens as written, preserving trailing zeros and large integers.
  const lines = useMemo(() => text.split(/\r?\n/), [text])
  const find = norm(query)
  const visible = lines
    .map((line, i) => ({ line, i }))
    .filter((x) => !find || norm(x.line).includes(find))
  return (
    <div className="repo-source">
      <div>
        <label>
          <Search size={15} />
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder={t('Filtrar líneas', 'Filter lines', 'Zeilen filtern')}
            aria-label={t('Filtrar líneas', 'Filter lines', 'Zeilen filtern')}
          />
        </label>
        <small>
          {visible.length} / {lines.length}
        </small>
      </div>
      <pre className={code ? 'program' : ''} tabIndex={0}>
        {visible.slice(0, 2500).map(({ line, i }) => (
          <span className={/^\s*(#|\/\/)/.test(line) ? 'comment' : ''} key={i}>
            <i aria-hidden="true">{i + 1}</i>
            <code>{line || ' '}</code>
          </span>
        ))}
      </pre>
      {visible.length > 2500 && (
        <p>
          {t(
            'Se muestran las primeras 2500 líneas. Filtrá para ver otras.',
            'Showing the first 2500 lines. Filter to see others.',
            'Die ersten 2500 Zeilen werden angezeigt. Filter für weitere Zeilen verwenden.',
          )}
        </p>
      )}
    </div>
  )
}
