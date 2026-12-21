import { useEffect, useRef, lazy, Suspense, useState, type ReactNode } from 'react'
import {
  X,
  Orbit,
  AudioLines,
  Waypoints,
  Waves,
  Network,
  Lightbulb,
  NotebookText,
  MessagesSquare,
  FlaskConical,
  Sparkles,
  Pin,
  ArrowRight,
  ChevronRight,
  Paperclip,
  FileText,
  Download,
  Image,
  FileArchive,
  TableProperties,
  BookOpen,
  Check,
  FileDown,
  Plus,
} from 'lucide-react'
import {
  author,
  date,
  demo,
  fileUrl,
  kindName,
  markdownExport,
  norm,
  relative,
  save,
  size,
  statusName,
  t,
  verdictName,
} from './data'
import type { Attachment, Entry, State, Study } from '../shared'

const Reader = lazy(() => import('./Markdown'))

export function Markdown({ value }: { value: string }) {
  return (
    <Suspense fallback={<div className="prose">{value}</div>}>
      <Reader value={value} />
    </Suspense>
  )
}
export function Wave() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const draw = () => {
      const ctx = canvas.getContext('2d')!
      const { width: w, height: h } = canvas.getBoundingClientRect()
      const px = Math.min(3, window.devicePixelRatio || 1)
      canvas.width = w * px
      canvas.height = h * px
      ctx.scale(px, px)
      ctx.fillStyle = '#81e9e645'
      for (let x = w - 14; x > 0; x -= 18) for (let y = 12; y < h; y += 18) ctx.fillRect(x, y, 1, 1)
      const tau = 2 * Math.PI
      const R = Math.min(h * 0.46, w * 0.28)
      ctx.translate(w * 0.6, h * 0.48)
      ctx.rotate(-0.49)
      for (let k = 0; k < 103; k++) {
        const f = k / 102,
          a = tau * f
        ctx.beginPath()
        for (let j = 0; j <= 280; j++) {
          const u = (tau * j) / 280
          const r = R * (1 + 0.42 * Math.sin(2 * u + a) + 0.1 * Math.cos(a))
          const x = r * Math.cos(u),
            y = r * Math.sin(u),
            z = R * 0.53 * Math.cos(2 * u + a)
          const X = x * 1.08,
            Y = y * 0.53 + z * 0.77
          if (j === 0) ctx.moveTo(X, Y)
          else ctx.lineTo(X, Y)
        }
        ctx.strokeStyle =
          'hsla(' +
          (164 + 30 * f) +
          ',95%,' +
          (64 + 17 * Math.cos(a + 0.4)) +
          '%,' +
          (0.38 + 0.22 * Math.cos(a)) +
          ')'
        ctx.lineWidth = 0.75
        ctx.stroke()
      }
    }
    const resize = new ResizeObserver(draw)
    resize.observe(canvas)
    draw()
    return () => resize.disconnect()
  }, [])
  return <canvas aria-hidden ref={ref} className="wave" />
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    const focus = el.querySelector<HTMLElement>('[data-start]')
    focus?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" onClick={close} className="icon" aria-label={t('Cerrar', 'Close')}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export type Panel =
  | { mode: 'study'; study?: Study }
  | { mode: 'entry'; study?: Study; finding?: boolean }
  | { mode: 'read'; entry: Entry }
  | { mode: 'upload'; study?: Study }
  | { mode: 'history' | 'approve'; study: Study }
  | { mode: 'image'; file: Attachment }
  | { mode: 'search' | 'export' | 'settings' }
export type Lab = {
  data: State
  studies: Study[]
  latest: Map<string, string>
  show: (p: Panel) => void
  pin: (id: string) => void
  pinned: string[]
  go: (url: string) => void
  notify: (text: string) => void
}
const glyphs = [Orbit, Waypoints, AudioLines, Network, Waves]
export function StudyIcon({ study }: { study: Study }) {
  const idx = ['rings', 'paths', 'resonance', 'memory', 'sample'].indexOf(study.id)
  const n = idx < 0 ? parseInt(study.id.slice(0, 4), 16) % glyphs.length || 0 : idx
  const Glyph = glyphs[n]
  return (
    <span className={'symbol c' + n}>
      <Glyph size={21} />
    </span>
  )
}
export function signatures(lab: Lab, study: Study) {
  return lab.data.approvals.filter((a) => a.studyId === study.id && a.revision === study.revision)
}
export function pending(lab: Lab, study: Study) {
  return !!study.joint && signatures(lab, study).length < 2
}
export function StatusTag({ study, lab }: { study: Study; lab?: Lab }) {
  if (lab && study.status === 'active' && pending(lab, study))
    return (
      <span className="pill review">
        <i />
        {t('Falta acuerdo', 'Pending agreement')}
      </span>
    )
  return (
    <span className={'pill ' + study.status}>
      <i />
      {statusName[study.status]}
    </span>
  )
}
export const kindIcons = {
  note: NotebookText,
  finding: Sparkles,
  hypothesis: Lightbulb,
  experiment: FlaskConical,
  comment: MessagesSquare,
}
export function EntryIcon({ entry }: { entry: Entry }) {
  const Glyph = kindIcons[entry.kind]
  return (
    <span className={'symbol ' + entry.kind}>
      <Glyph size={17} />
    </span>
  )
}
export function VerdictTag({ entry }: { entry: Entry }) {
  return entry.verdict && <span className={'pill ' + entry.verdict}>{verdictName[entry.verdict]}</span>
}
export function Studies({ list, lab, short = false }: { list: Study[]; lab: Lab; short?: boolean }) {
  return (
    <div className="studylist">
      {list.map((study) => (
        <div className="studyrow" key={study.id}>
          <a href={'#/study/' + study.id}>
            <StudyIcon study={study} />
            <div className="flexible">
              <b>{study.title}</b>
              <small>{study.topic || t('Sin tema', 'No topic')}</small>
            </div>
            <StatusTag study={study} lab={lab} />
            <small className="studydate">{relative(lab.latest.get(study.id) ?? study.updatedAt)}</small>
            {short && <ChevronRight size={16} />}
          </a>
          {!short && (
            <button
              className={'icon' + (lab.pinned.includes(study.id) ? ' pinned' : '')}
              aria-label={lab.pinned.includes(study.id) ? t('Desfijar', 'Unpin') : t('Fijar', 'Pin')}
              onClick={() => lab.pin(study.id)}
            >
              <Pin size={17} />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
export function Log({ entries, lab, short = false }: { entries: Entry[]; lab: Lab; short?: boolean }) {
  return (
    <div className={short ? 'timeline' : 'entries'}>
      {entries.map((e) => {
        const name = lab.data.studies.find((s) => s.id === e.studyId)?.title
        return (
          <button className="entry" key={e.id} onClick={() => lab.show({ mode: 'read', entry: e })}>
            <EntryIcon entry={e} />
            <div className="flexible">
              <div className="entrytag">
                <span className={e.kind}>{kindName[e.kind]}</span>
                <small>{short ? relative(e.createdAt) : date(e.createdAt, true)}</small>
              </div>
              <b>{e.title}</b>
              <small>
                {name}
                {!short && ' · ' + author(e.author)}
              </small>
            </div>
            {!short && (
              <>
                <VerdictTag entry={e} />
                <ChevronRight size={17} />
              </>
            )}
          </button>
        )
      })}
    </div>
  )
}
export function Empty({
  children,
  action,
  onAction,
}: {
  children: ReactNode
  action?: string
  onAction?: () => void
}) {
  return (
    <div className="empty">
      <BookOpen size={23} />
      <p>{children}</p>
      {action && (
        <button className="link" onClick={onAction}>
          <Plus size={16} />
          {action}
        </button>
      )}
    </div>
  )
}
export const isImage = (name: string) => /\.(png|jpe?g|webp)$/i.test(name)
export function Files({ lab, files }: { lab: Lab; files: Attachment[] }) {
  return (
    <div className="files">
      {files.map((f) => {
        const Pic = isImage(f.name)
          ? Image
          : /\.(csv|json|npz)$/i.test(f.name)
            ? TableProperties
            : /\.zip$/i.test(f.name)
              ? FileArchive
              : FileText
        return (
          <div className="filerow" key={f.id}>
            {isImage(f.name) ? (
              <button className="thumbnail" onClick={() => lab.show({ mode: 'image', file: f })}>
                <img loading="lazy" src={fileUrl(f.id)} alt={f.name} />
              </button>
            ) : (
              <span className="symbol c0">
                <Pic />
              </span>
            )}
            <div className="flexible">
              <b>{f.name}</b>
              <small>
                <a href={'#/study/' + f.studyId}>
                  {lab.data.studies.find((s) => s.id === f.studyId)?.title}
                </a>{' '}
                · {size(f.size)} · {date(f.createdAt)}
              </small>
            </div>
            <a
              className="icon"
              href={fileUrl(f.id)}
              download={f.name}
              aria-label={t('Descargar', 'Download')}
            >
              <Download size={18} />
            </a>
          </div>
        )
      })}
    </div>
  )
}
export function ViewPanel({ lab, panel, close }: { lab: Lab; panel: Panel; close: () => void }) {
  const d = lab.data
  if (panel.mode === 'read') {
    const e = panel.entry
    const st = d.studies.find((s) => s.id === e.studyId)
    return (
      <Modal title={kindName[e.kind]} wide close={close}>
        <article className="pad">
          <div className="inline">
            <EntryIcon entry={e} />
            <a href={'#/study/' + e.studyId} onClick={close}>
              {st?.title}
            </a>
            <VerdictTag entry={e} />
          </div>
          <h2 className="posttitle">{e.title}</h2>
          <small>
            {author(e.author)} · {date(e.createdAt, true)}
            {e.revision && ' · v' + e.revision}
          </small>
          <Markdown value={e.body} />
        </article>
        <footer>
          <button
            className="secondary"
            onClick={() => save(e.title + '.md', '# ' + e.title + '\n\n' + e.body)}
          >
            <FileDown />
            {t('Descargar', 'Download')}
          </button>
          <button className="primary" onClick={() => lab.go('/study/' + e.studyId)}>
            {t('Ver estudio', 'Open study')}
            <ArrowRight />
          </button>
        </footer>
      </Modal>
    )
  }
  if (panel.mode === 'history') {
    const st = panel.study
    return (
      <Modal title={t('Historial de versiones', 'Version history')} close={close} wide>
        <section className="pad revisions">
          {[st, ...d.history.filter((h) => h.id === st.id).sort((a, b) => b.revision - a.revision)].map(
            (s) => (
              <details open={s.revision === st.revision} key={s.revision}>
                <summary>
                  v{s.revision} · {date(s.updatedAt, true)} · {author(s.author)}
                </summary>
                <h3>{s.title}</h3>
                <div className="inline">
                  <StatusTag study={s} />
                  {s.topic}
                </div>
                <Markdown value={s.question} />
                {d.approvals
                  .filter((a) => a.studyId === st.id && a.revision === s.revision)
                  .map((a) => (
                    <span className="stamp" key={a.author}>
                      <Check size={15} /> {author(a.author)} · {date(a.createdAt, true)}
                    </span>
                  ))}
              </details>
            ),
          )}
        </section>
      </Modal>
    )
  }
  if (panel.mode === 'image') {
    const f = panel.file
    return (
      <Modal title={f.name} close={close} wide>
        <div className="pad">
          <img className="full" src={fileUrl(f.id)} alt={f.name} />
        </div>
        <footer>
          <a className="primary" href={fileUrl(f.id)} download={f.name}>
            <Download />
            {t('Descargar', 'Download')}
          </a>
        </footer>
      </Modal>
    )
  }
  if (panel.mode === 'settings') {
    return (
      <Modal title={t('Espacio de trabajo', 'Workspace')} close={close}>
        <div className="pad info">
          <h3>
            {demo
              ? t('Laboratorio de ejemplo', 'Demo lab')
              : d.local
                ? t('Laboratorio local', 'Local lab')
                : t('Laboratorio privado', 'Private lab')}
          </h3>
          <p>
            {demo
              ? t(
                  'Los estudios de esta demo son ficticios. Los cambios se guardan en un espacio local separado.',
                  'These studies are fictional. Changes are kept in separate local storage.',
                )
              : d.local
                ? t(
                    'Los datos quedan en este equipo. No se sincronizan con GitHub. Cualquier persona con acceso a esta sesión local puede leerlos.',
                    'Data stays on this device, separate from GitHub. Anyone with access to this local session can read it.',
                  )
                : t(
                    'Las personas con acceso a este espacio pueden ver los estudios, las entradas y los archivos que agregues.',
                    'Everyone with access to this workspace can read the studies, entries and files you add.',
                  )}
          </p>
          <small>{author(d.user)} · DOFT Lab 0.1</small>
          <p>
            {t(
              'Los estudios guardan cada versión. La bitácora conserva el registro original. Para corregirlo, agregá una nueva entrada.',
              'Studies keep every revision. To correct a journal entry, add a new one. The original is preserved.',
            )}
          </p>
          {!d.local && <a href="/cdn-cgi/access/logout">{t('Cerrar sesión', 'Sign out')}</a>}
        </div>
      </Modal>
    )
  }
  if (panel.mode === 'export') {
    const stamp = 'doft-lab-' + new Date().toISOString().slice(0, 10)
    return (
      <Modal title={t('Exportar registros', 'Export records')} close={close}>
        <div className="pad info">
          <p>
            {t(
              'Descargá los registros de este espacio. Los archivos adjuntos se enumeran en la exportación y se descargan por separado en Archivos.',
              'Download workspace records. Attachments are listed in the export and downloaded separately under Files.',
            )}
          </p>
          <button
            className="option"
            onClick={() => save(stamp + '.json', JSON.stringify(d, null, 2), 'application/json')}
          >
            <Download />
            <div>
              <b>JSON</b>
              <small>
                {t('Registros, versiones y aprobaciones', 'Records, versions and approvals')}
              </small>
            </div>
          </button>
          <button className="option" onClick={() => save(stamp + '.md', markdownExport(d))}>
            <FileText />
            <div>
              <b>Markdown</b>
              <small>{t('Estudios actuales y bitácora', 'Current studies and journal')}</small>
            </div>
          </button>
        </div>
      </Modal>
    )
  }
  return null
}
export function SearchPanel({ lab, close }: { lab: Lab; close: () => void }) {
  const [q, setQ] = useState('')
  const match = (s: string) => norm(s).includes(norm(q))
  const studies = lab.studies.filter((s) => match(s.title + ' ' + s.topic + ' ' + s.question))
  const entries = lab.data.entries.filter((e) => match(e.title + ' ' + e.body)).slice(0, 20)
  const files = lab.data.files.filter((f) => match(f.name)).slice(0, 20)
  return (
    <Modal title={t('Buscar en el laboratorio', 'Search the lab')} close={close}>
      <div className="pad searchresults">
        <input
          type="search"
          data-start
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('Estudios, entradas, archivos…', 'Studies, entries, files…')}
        />
        {[
          ...studies.map((s) => (
            <button className="result" key={s.id} onClick={() => lab.go('/study/' + s.id)}>
              <StudyIcon study={s} />
              {s.title}
            </button>
          )),
          ...entries.map((e) => (
            <button className="result" key={e.id} onClick={() => lab.show({ mode: 'read', entry: e })}>
              <EntryIcon entry={e} />
              {e.title}
            </button>
          )),
          ...files.map((f) => (
            <a className="result" key={f.id} href={fileUrl(f.id)} download={f.name}>
              <Paperclip size={18} />
              {f.name}
              <Download size={15} />
            </a>
          )),
        ]}
        {!studies.length && !entries.length && !files.length && (
          <Empty>{t('Sin resultados', 'No results')}</Empty>
        )}
      </div>
    </Modal>
  )
}
