import { Stations } from './Stations'
import { stationQuery } from '../stations'
import { useEffect, useLayoutEffect, useRef, lazy, Suspense, useState, type ReactNode } from 'react'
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
  FolderGit2,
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
  trialsName,
  trialOrigin,
  trialScope,
  trialLabel,
  language,
  localizedMarkdown,
  languages,
  type Language,
  changeLanguage,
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
  duration,
  inProgress,
} from './data'
import { OutcomeBadge } from './StudyOutcome'
import { Discussion } from './Discussion'
import { PublicLinks } from './PublicLinks'
import type { RecordLabels } from '../record-labels'
import type { StudyProgress } from './studyTree'
import type { Attachment, Entry, State, Study } from '../shared'

const Reader = lazy(() => import('./Markdown'))

export function Markdown({ value, restricted }: { value: string; restricted?: boolean }) {
  return (
    <Suspense fallback={<div className="prose">{localizedMarkdown(value)}</div>}>
      <Reader value={value} restricted={restricted} />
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
export function LanguagePicker() {
  return (
    <div className="lang" role="group" aria-label={t('Idioma', 'Language', 'Sprache')}>
      {(Object.keys(languages) as Language[]).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          title={languages[code]}
          aria-label={languages[code]}
          aria-pressed={language === code}
          onClick={() => changeLanguage(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

export function Modal({
  title,
  close,
  children,
  wide = false,
  withLanguage = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
  withLanguage?: boolean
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
        {withLanguage && <LanguagePicker />}
        <button
          type="button"
          onClick={close}
          className="icon"
          aria-label={t('Cerrar', 'Close', 'Schließen')}
        >
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export type Panel =
  | { mode: 'study'; study?: Study }
  | { mode: 'entry'; study?: Study; finding?: boolean; trial?: boolean }
  | { mode: 'read'; entry: Entry }
  | { mode: 'upload'; study?: Study }
  | { mode: 'history' | 'approve'; study: Study }
  | { mode: 'image'; file: Attachment }
  | { mode: 'search' | 'export' | 'settings' | 'site' }
export type Lab = RecordLabels & {
  reload: () => Promise<void>
  data: State
  today: string
  progress: Map<string, StudyProgress>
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
  const started = lab?.progress.get(study.id)?.started
  if (lab && started && study.status === 'idea')
    return (
      <span className="pill active dev-pill">
        <i />
        {inProgress()} · {duration(started, lab.today)}
      </span>
    )
  if (lab && study.status === 'active' && pending(lab, study))
    return (
      <span className="pill review">
        <i />
        {t('Falta acuerdo', 'Pending agreement', 'Freigabe ausstehend')}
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
              <b>
                <Stations lab={lab} record={study} />
                {lab.label('title', study.title)}
              </b>
              <small>{lab.label('topic', study.topic) || t('Sin tema', 'No topic', 'Ohne Thema')}</small>
            </div>
            {study.status === 'closed' ? (
              <span className="closed-study-tags">
                <StatusTag study={study} lab={lab} />
                <OutcomeBadge study={study} />
              </span>
            ) : (
              <StatusTag study={study} lab={lab} />
            )}
            <small className="studydate">{relative(lab.latest.get(study.id) ?? study.updatedAt)}</small>
            {short && <ChevronRight size={16} />}
          </a>
          {!short && (
            <button
              className={'icon' + (lab.pinned.includes(study.id) ? ' pinned' : '')}
              aria-label={
                lab.pinned.includes(study.id)
                  ? t('Desfijar', 'Unpin', 'Lösen')
                  : t('Fijar', 'Pin', 'Anheften')
              }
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
        const count =
          e.kind === 'experiment' ? lab.data.discussions?.filter((p) => p.entryId === e.id).length : 0
        return (
          <button className="entry" key={e.id} onClick={() => lab.show({ mode: 'read', entry: e })}>
            <EntryIcon entry={e} />
            <div className="flexible">
              <div className="entrytag">
                <span className={e.kind}>{kindName[e.kind]}</span>
                {!!count && (
                  <small className="trial-count">
                    <MessagesSquare size={14} /> {count}
                  </small>
                )}
                <small>{short ? relative(e.createdAt) : date(e.createdAt, true)}</small>
              </div>
              <b>
                <Stations lab={lab} record={e} />
                {lab.label('title', e.title)}
              </b>
              <small>
                {lab.label('title', name)}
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
              <b>
                <a
                  className="repo-file-link"
                  href={'#/repo/' + f.studyId + '/' + (/\.zip$/i.test(f.name) ? f.id : '-/' + f.id)}
                >
                  {f.name}
                </a>
              </b>
              <small>
                <a href={'#/study/' + f.studyId}>
                  {lab.label('title', lab.data.studies.find((s) => s.id === f.studyId)?.title)}
                </a>{' '}
                · {size(f.size)} · {date(f.createdAt)}
              </small>
            </div>
            <a
              className="icon"
              href={fileUrl(f.id)}
              download={f.name}
              aria-label={t('Descargar', 'Download', 'Herunterladen')}
            >
              <Download size={18} />
            </a>
          </div>
        )
      })}
    </div>
  )
}
function BackupOption({ files, stamp }: { files: Attachment[]; stamp: string }) {
  const active = useRef<AbortController | null>(null)
  const [status, setStatus] = useState<
    'idle' | 'cancelled' | 'requested' | 'failed' | { done: number; total: number }
  >('idle')
  const running = typeof status === 'object'
  const bytes = files.reduce((sum, file) => sum + file.size, 0)
  useLayoutEffect(() => () => active.current?.abort(), [])

  function cancel() {
    active.current?.abort()
    setStatus('cancelled')
  }

  async function download() {
    active.current = new AbortController()
    const { signal } = active.current
    setStatus({ done: 0, total: 0 })
    try {
      const { createBackup } = await import('./backup')
      if (signal.aborted) return
      const blob = await createBackup(signal, (done, total) => {
        if (!signal.aborted) setStatus({ done, total })
      })
      if (signal.aborted) return
      save(stamp + '.zip', blob)
      setStatus('requested')
    } catch {
      if (!signal.aborted) setStatus('failed')
    }
  }

  return (
    <div className="backup">
      <h3 className="inline">
        <FileArchive size={19} />
        {t('Copia completa · ZIP', 'Full backup · ZIP', 'Vollständige Sicherung · ZIP')}
      </h3>
      <p>
        {t(
          'Estudios, bitácora, versiones, aprobaciones, fuentes y evaluaciones.',
          'Studies, journal, versions, approvals, sources and assessments.',
          'Studien, Laborbuch, Versionen, Freigaben, Quellen und Bewertungen.',
        )}
      </p>
      <small className="inline">
        <Paperclip size={14} />
        {files.length === 1
          ? t('1 adjunto', '1 attachment', '1 Anhang')
          : files.length + t(' adjuntos', ' attachments', ' Anhänge')}
        {' · ≈ ' + size(bytes)}
      </small>
      <button
        data-start
        data-testid="export-zip"
        aria-describedby="export-privacy"
        type="button"
        className={running ? 'secondary' : 'primary'}
        onClick={running ? cancel : download}
      >
        {running ? <X /> : <Download />}
        {running
          ? t('Cancelar', 'Cancel', 'Abbrechen')
          : t('Descargar ZIP', 'Download ZIP', 'ZIP herunterladen')}
      </button>
      {running && (
        <progress
          aria-label={t(
            'Adjuntos incluidos en el ZIP',
            'Attachments added to the ZIP',
            'Zur ZIP-Datei hinzugefügte Anhänge',
          )}
          value={status.total ? status.done : undefined}
          max={status.total || 1}
        />
      )}
      <span role="status">
        {running && t('Preparando ZIP…', 'Preparing ZIP…', 'ZIP-Datei wird vorbereitet…')}
        {running &&
          status.total > 0 &&
          ' ' +
            status.done +
            t(' de ', ' of ', ' von ') +
            status.total +
            (status.total === 1
              ? t(' adjunto', ' attachment', ' Anhang')
              : t(' adjuntos', ' attachments', ' Anhänge'))}
        {status === 'cancelled' && t('Copia cancelada.', 'Backup cancelled.', 'Sicherung abgebrochen.')}
        {status === 'requested' &&
          t(
            'Descarga solicitada. Revisá las descargas del navegador.',
            'Download requested. Check your browser’s downloads.',
            'Download angefordert. Sieh in den Downloads deines Browsers nach.',
          )}
      </span>
      {status === 'failed' && (
        <div role="alert">
          {t(
            'No se pudo completar el ZIP. Verificá que tengas conexión y que tu sesión siga activa. Volvé a intentarlo.',
            'Could not complete the ZIP. Check that you’re online and signed in, then try again.',
            'Die ZIP-Datei konnte nicht erstellt werden. Prüfe, ob du online und angemeldet bist, und versuche es erneut.',
          )}
        </div>
      )}
    </div>
  )
}
export function TrialContent({
  lab,
  entry,
  inline = false,
}: {
  lab: Lab
  entry: Entry
  inline?: boolean
}) {
  return (
    <>
      {!inline && entry.trialOutcome && (
        <div className="trial-summary">
          <span className={'trial-outcome ' + entry.trialOutcome}>{trialLabel(entry.trialOutcome)}</span>
          {entry.trialSummary && <p>{localizedMarkdown(entry.trialSummary)}</p>}
        </div>
      )}
      <Markdown value={entry.body} restricted={lab.data.reviewer} />
      {entry.trialLimit && (
        <div className="trial-limit">
          <strong>{trialScope()}</strong>
          <p>{localizedMarkdown(entry.trialLimit)}</p>
        </div>
      )}
      {entry.trialSource && (
        <p className="trial-source">
          <strong>{trialOrigin()}</strong> · {localizedMarkdown(entry.trialSource)}
        </p>
      )}
      <Discussion lab={lab} entry={entry} />
    </>
  )
}

export function EntryArticle({ lab, entry: e, close }: { lab: Lab; entry: Entry; close?: () => void }) {
  const st = lab.data.studies.find((s) => s.id === e.studyId)
  return (
    <article className={close ? 'pad' : 'box pad standalone-entry'}>
      <div className="inline">
        <EntryIcon entry={e} />
        {st && (
          <a
            href={'#/study/' + st.id}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              lab.go('/study/' + st.id)
            }}
          >
            {lab.label('title', st.title)}
          </a>
        )}
        <VerdictTag entry={e} />
        {st && e.kind === 'experiment' && (
          <a className="link" href={'#/study/' + e.studyId + '/trials/' + e.id} onClick={close}>
            <FlaskConical size={16} />
            {trialsName()}
          </a>
        )}
        {st && lab.data.files.some((f) => f.studyId === e.studyId) && (
          <a className="link" href={'#/repo/' + e.studyId} onClick={close}>
            <FolderGit2 size={16} />
            {t('Repositorio', 'Repository', 'Repository')}
          </a>
        )}
      </div>
      <Stations lab={lab} record={e} full />
      <h2 className="posttitle">{lab.label('title', e.title)}</h2>
      <small>
        {author(e.author)} · {date(e.createdAt, true)}
        {e.revision && t(' · Estudio v', ' · Study v', ' · Studie v') + e.revision}
      </small>
      {lab.mapText('readingNote', e.id) && (
        <p className="gl-reading-note">
          {lab.mapText('readingNote', e.id)}{' '}
          <a href="#/glossary/networks" onClick={close}>
            {t('Glosario', 'Glossary', 'Glossar')}
          </a>
        </p>
      )}
      {e.kind === 'experiment' ? (
        <TrialContent lab={lab} entry={e} key={e.id} />
      ) : (
        <Markdown value={e.body} />
      )}
    </article>
  )
}
export function ViewPanel({ lab, panel, close }: { lab: Lab; panel: Panel; close: () => void }) {
  const d = lab.data
  if (panel.mode === 'site') {
    return (
      <Modal title="DOFT.space" close={close}>
        <PublicLinks close={close} />
      </Modal>
    )
  }
  if (panel.mode === 'read') {
    const e = panel.entry
    const hasStudy = d.studies.some((s) => s.id === e.studyId)
    return (
      <Modal title={kindName[e.kind]} wide withLanguage close={close}>
        <EntryArticle lab={lab} entry={e} close={close} />
        <footer>
          <button
            className="secondary"
            onClick={() => save(e.title + '.md', '# ' + e.title + '\n\n' + e.body)}
          >
            <FileDown />
            {t('Descargar', 'Download', 'Herunterladen')}
          </button>
          {hasStudy ? (
            <button className="primary" onClick={() => lab.go('/study/' + e.studyId)}>
              {t('Ver estudio', 'Open study', 'Studie öffnen')}
              <ArrowRight />
            </button>
          ) : (
            <button className="secondary" disabled>
              {t('Estudio no disponible', 'Study unavailable', 'Studie nicht verfügbar')}
            </button>
          )}
        </footer>
      </Modal>
    )
  }
  if (panel.mode === 'history') {
    const st = panel.study
    return (
      <Modal
        title={t('Historial de versiones', 'Version history', 'Versionsverlauf')}
        close={close}
        wide
      >
        <section className="pad revisions">
          {[st, ...d.history.filter((h) => h.id === st.id).sort((a, b) => b.revision - a.revision)].map(
            (s) => (
              <details open={s.revision === st.revision} key={s.revision}>
                <summary>
                  v{s.revision} · {date(s.updatedAt, true)} · {author(s.author)}
                </summary>
                <h3>{lab.label('title', s.title)}</h3>
                <div className="inline">
                  <StatusTag study={s} />
                  <OutcomeBadge study={s} />
                  {lab.label('topic', s.topic)}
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
            {t('Descargar', 'Download', 'Herunterladen')}
          </a>
        </footer>
      </Modal>
    )
  }
  if (panel.mode === 'settings') {
    return (
      <Modal title={t('Espacio de trabajo', 'Workspace', 'Arbeitsbereich')} close={close}>
        <div className="pad info">
          <h3>
            {demo
              ? t('Laboratorio de ejemplo', 'Demo lab', 'Demo-Labor')
              : d.local
                ? t('Laboratorio local', 'Local lab', 'Lokales Labor')
                : t('Laboratorio privado', 'Private lab', 'Privates Labor')}
          </h3>
          <p>
            {demo
              ? t(
                  'Los estudios de esta demo son ficticios. Los cambios se guardan en un espacio local separado.',
                  'These studies are fictional. Changes are kept in separate local storage.',
                  'Die Studien in dieser Demo sind fiktiv. Änderungen werden separat auf diesem Gerät gespeichert.',
                )
              : d.local
                ? t(
                    'Los datos quedan en este equipo. No se sincronizan con GitHub. Cualquier persona con acceso a esta sesión local puede leerlos.',
                    'Data stays on this device, separate from GitHub. Anyone with access to this local session can read it.',
                    'Die Daten bleiben auf diesem Gerät und sind von GitHub getrennt. Wer Zugriff auf diese lokale Sitzung hat, kann sie lesen.',
                  )
                : t(
                    'Los editores ven todos los estudios, entradas y archivos. Cada revisor ve las pruebas que se le compartieron y sus conversaciones.',
                    'Editors see every study, entry and file. Reviewers see the tests shared with them and their discussions.',
                    'Wer bearbeitet, sieht alle Studien, Einträge und Dateien. Zur Begutachtung sind nur die jeweils geteilten Tests und Diskussionen sichtbar.',
                  )}
          </p>
          <small>{author(d.user)} · DOFT Lab 0.1</small>
          <p>
            {t(
              'Los estudios guardan cada versión. La bitácora conserva el registro original. Para corregirlo, agregá una nueva entrada.',
              'Studies keep every revision. To correct a journal entry, add a new one. The original is preserved.',
              'Alle Versionen einer Studie bleiben erhalten. Für Korrekturen im Laborbuch legst du einen neuen Eintrag an. Das Original bleibt erhalten.',
            )}
          </p>
          {!d.local && <a href="/cdn-cgi/access/logout">{t('Cerrar sesión', 'Sign out', 'Abmelden')}</a>}
        </div>
      </Modal>
    )
  }
  if (panel.mode === 'export') {
    const stamp = 'doft-lab-' + new Date().toISOString().slice(0, 10)
    return (
      <Modal title={t('Exportar registros', 'Export records', 'Daten exportieren')} close={close}>
        <div className="pad info">
          <p id="export-privacy">
            {t(
              'Las descargas contienen información privada y se guardan sin cifrar.',
              'Downloads contain private information and are not encrypted.',
              'Die Downloads enthalten private Informationen und sind unverschlüsselt.',
            )}
          </p>
          <BackupOption files={d.files} stamp={stamp} />
          <h3>{t('Sin adjuntos', 'Without attachments', 'Ohne Anhänge')}</h3>
          <button
            className="option"
            onClick={() => save(stamp + '.json', JSON.stringify(d, null, 2), 'application/json')}
          >
            <Download />
            <div>
              <b>JSON</b>
              <small>
                {t(
                  'Registros, versiones y aprobaciones',
                  'Records, versions and approvals',
                  'Datensätze, Versionen und Freigaben',
                )}
              </small>
            </div>
          </button>
          <button className="option" onClick={() => save(stamp + '.md', markdownExport(d))}>
            <FileText />
            <div>
              <b>Markdown</b>
              <small>
                {t(
                  'Estudios, bitácora, fuentes e informe UMF',
                  'Studies, journal, sources and UMF report',
                  'Studien, Laborbuch, Quellen und UMF-Bericht',
                )}
              </small>
            </div>
          </button>
        </div>
      </Modal>
    )
  }
  return null
}
export function entryMatches(lab: Lab, query: string) {
  const term = norm(query)
  const code = lab.hasStations ? stationQuery(query) : undefined
  if (code) return (e: Entry) => lab.stations(e).includes(code)
  const conversations = new Set<string>()
  if (term)
    for (const post of lab.data.discussions ?? []) {
      if (norm(post.author + ' ' + post.body).includes(term)) conversations.add(post.entryId)
    }
  return (e: Entry) =>
    !term ||
    conversations.has(e.id) ||
    norm(
      [
        lab.terms('title', e.title),
        e.body,
        e.trialSummary,
        e.trialLimit,
        e.trialSource,
        e.trialOutcome && trialLabel(e.trialOutcome),
      ].join(' '),
    ).includes(term)
}

export function SearchPanel({ lab, close }: { lab: Lab; close: () => void }) {
  const [q, setQ] = useState('')
  const code = lab.hasStations ? stationQuery(q) : undefined
  const match = (s: string) => norm(s).includes(norm(q))
  const studies = lab.studies.filter((s) =>
    code
      ? lab.stations(s).includes(code)
      : match(lab.terms('title', s.title) + ' ' + lab.terms('topic', s.topic) + ' ' + s.question),
  )
  const entries = lab.data.entries.filter(entryMatches(lab, q)).slice(0, code ? undefined : 20)
  const reports = code
    ? lab.data.assessments.flatMap((a) => {
        if (!lab.stations(a).includes(code)) return []
        const entry = lab.data.entries.find((e) => e.id === a.entryId)
        return entry ? [{ a, entry }] : []
      })
    : []
  const files = code ? [] : lab.data.files.filter((f) => match(f.name)).slice(0, 20)
  return (
    <Modal title={t('Buscar en el laboratorio', 'Search the lab', 'Labor durchsuchen')} close={close}>
      <div className="pad searchresults">
        <input
          type="search"
          data-start
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t(
            'Estaciones, estudios, entradas, archivos…',
            'Stations, studies, entries, files…',
            'Stationen, Studien, Einträge, Dateien…',
          )}
        />
        {[
          ...studies.map((s) => (
            <button className="result" key={s.id} onClick={() => lab.go('/study/' + s.id)}>
              <StudyIcon study={s} />
              <span>
                <Stations lab={lab} record={s} />
                {lab.label('title', s.title)}
              </span>
            </button>
          )),
          ...entries.map((e) => (
            <button className="result" key={e.id} onClick={() => lab.show({ mode: 'read', entry: e })}>
              <EntryIcon entry={e} />
              <span>
                <Stations lab={lab} record={e} />
                {lab.label('title', e.title)}
              </span>
            </button>
          )),
          ...reports.map(({ a, entry }) => (
            <button
              className="result"
              key={'assessment-' + a.id}
              onClick={() => lab.go('/umf/' + entry.studyId)}
            >
              <FileText size={17} />
              <span>
                <Stations lab={lab} record={a} />
                UMF {a.umfVersion} · {lab.label('title', entry.title)}
              </span>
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
        {!studies.length && !entries.length && !reports.length && !files.length && (
          <Empty>{t('Sin resultados', 'No results', 'Keine Treffer')}</Empty>
        )}
      </div>
    </Modal>
  )
}
