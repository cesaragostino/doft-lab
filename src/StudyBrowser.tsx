import { Stations, stationBranches, stationName } from './Stations'
import type { Station } from '../stations'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  CircleDot,
  Clock3,
  Download,
  FileText,
  FolderTree,
  History,
  ListChecks,
  NotebookText,
  FlaskConical,
  Target,
  Database,
  Paperclip,
  ClipboardList,
  FolderGit2,
} from 'lucide-react'
import type { Study } from '../shared'
import { clock, type Source } from '../evidence'
import { OutcomeBadge } from './StudyOutcome'
import { Studies, type Lab } from './components'
import {
  trialsName,
  trialLabel,
  t,
  localizedMarkdown,
  kindName,
  fileUrl,
  dayLabel,
  duration,
  inProgress,
  waiting,
} from './data'
import { formatNumber } from './evidenceLabels'
import { timeKey } from './TimeComparison'
import { treeGroups, type Branch, type StudyProgress } from './studyTree'
import './study-browser.css'

const icons = {
  developing: CircleDot,
  waiting: Clock3,
  review: CircleDashed,
  recorded: ListChecks,
  closed: CheckCircle2,
}
function groupName(phase: Branch) {
  return {
    developing: inProgress(),
    waiting: waiting(),
    review: t('En revisión', 'In review', 'In Prüfung'),
    recorded: t('Ideas realizadas', 'Completed ideas', 'Umgesetzte Ideen'),
    closed: t('Cerrados', 'Closed', 'Abgeschlossen'),
  }[phase]
}
type Folder = 'trials' | 'entries' | 'sources' | 'files'
function initial() {
  return {
    station: '' as Station | '',
    recent: false,
    collapsed: [] as Branch[],
    opened: '',
    folder: '' as Folder | '',
    cut: '',
  }
}
// Kept in memory by the shell so browser Back returns to the same item.
export function useBrowserState() {
  return useState(initial)
}
export type BrowserState = ReturnType<typeof useBrowserState>

function SourceList({
  rows,
  lab,
  studyId,
  browser,
}: {
  rows: Source[]
  lab: Lab
  studyId: string
  browser: BrowserState
}) {
  const [view, setView] = browser
  const cuts = new Map<string, Source[]>()
  for (const row of rows) {
    const key = timeKey(row.nominal, row.unit)
    if (!cuts.has(key)) cuts.set(key, [])
    cuts.get(key)!.push(row)
  }
  const keys = Array.from(cuts.keys()).sort().reverse()
  const active = cuts.has(view.cut) ? view.cut : keys.find((k) => cuts.get(k)![0].nominal) || keys[0]
  const label = (key: string) => {
    const row = cuts.get(key)![0]
    return row.nominal
      ? formatNumber(row.nominal, t) + ' ' + row.unit
      : t('Sin reloj', 'Without clock', 'Ohne Zeitangabe')
  }
  return (
    <>
      {keys.length > 1 && (
        <label className="tree-time">
          {t('Tiempo nominal', 'Nominal time', 'Sollzeit')}
          <select value={active} onChange={(e) => setView({ ...view, cut: e.target.value })}>
            {keys.map((k) => (
              <option key={k} value={k}>
                {label(k)} ({cuts.get(k)!.length})
              </option>
            ))}
          </select>
        </label>
      )}
      {cuts
        .get(active)!
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((row) => {
          const moment = clock(row)
          return (
            <a key={row.id} className="tree-leaf" href={'#/sources/' + studyId + '/' + row.id}>
              <span>{lab.sourceName(row)}</span>
              {moment && (
                <small>
                  t = {formatNumber(moment.actual, t)} {row.unit}
                </small>
              )}
              <ArrowUpRight />
            </a>
          )
        })}
      <a className="tree-more" href={'#/sources/' + studyId}>
        {t(
          'Ver catálogo y descargar CSV',
          'View catalogue and download CSV',
          'Katalog und CSV-Download',
        )}
        <ArrowRight />
      </a>
    </>
  )
}

function Contents({
  lab,
  study,
  browser,
  info,
}: {
  lab: Lab
  study: Study
  browser: BrowserState
  info: StudyProgress
}) {
  const [view, setView] = browser
  const id = study.id,
    data = lab.data
  const notes = data.entries.filter((e) => e.studyId === id)
  const trials = notes.filter((e) => e.kind === 'experiment').reverse()
  const entries = new Set(notes.map((e) => e.id))
  const reports = new Set(data.assessments.filter((a) => entries.has(a.entryId)).map((a) => a.entryId))
  const linked = new Set(data.sourceLinks.filter((s) => s.studyId === id).map((s) => s.sourceId))
  const sources = data.sources.filter((s) => linked.has(s.id))
  const files = data.files.filter((f) => f.studyId === id).sort((a, b) => a.name.localeCompare(b.name))
  const first =
    localizedMarkdown(study.question)
      .split(/\r?\n/)
      .find((s) => s.trim()) ?? ''
  const plain = first.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/(^#+\s+|[*~`])/g, '')
  const question = plain.length > 240 ? plain.slice(0, 237) + '…' : plain
  const reason =
    info.priority?.reason && !info.priority.focus ? localizedMarkdown(info.priority.reason) : ''
  const branch = (
    key: Folder,
    Icon: typeof NotebookText,
    text: string,
    count: number,
    children: ReactNode,
  ) => {
    const show = key === view.folder
    return (
      count > 0 && (
        <div className="tree-directory">
          <button
            className="tree-child"
            aria-expanded={show}
            aria-controls={'tree-' + key}
            onClick={() => setView({ ...view, folder: show ? '' : key })}
          >
            <ChevronRight className="tree-arrow" />
            <Icon />
            {text}
            <span className="tree-count">{count}</span>
          </button>
          <div className="tree-links" hidden={!show} id={'tree-' + key}>
            {show && children}
          </div>
        </div>
      )
    )
  }
  const hasContent = !!(notes.length || sources.length || files.length)
  return (
    <div className="tree-info">
      <Stations lab={lab} record={study} full />
      <p>{question}</p>
      {reason && reason !== question && <p className="tree-support">{reason}</p>}
      <div className="tree-context">
        {info.started && (
          <span>
            <CalendarDays />
            {t('Desde el ', 'Since ', 'Seit ')}
            {dayLabel(info.started)}
          </span>
        )}
        {study.topic && <span>{lab.label('topic', study.topic)}</span>}
      </div>
      <a className="tree-more" href={'#/study/' + id}>
        {hasContent
          ? t('Abrir estudio', 'Open study', 'Studie öffnen')
          : t('Abrir propuesta', 'Open proposal', 'Vorschlag öffnen')}
        <ArrowUpRight />
      </a>
      {branch(
        'trials',
        FlaskConical,
        trialsName(),
        trials.length,
        <>
          <a className="tree-more" href={'#/study/' + id + '/trials'}>
            {t('Ver todas las pruebas', 'View all tests', 'Alle Tests anzeigen')}
            <ArrowUpRight />
          </a>
          {trials.map((e) => (
            <a className="tree-leaf" key={e.id} href={'#/study/' + id + '/trials/' + e.id}>
              <span>
                <Stations lab={lab} record={e} />
                {lab.label('title', e.title)}
              </span>
              <small>{e.trialOutcome ? trialLabel(e.trialOutcome) : kindName.experiment}</small>
              <ArrowUpRight />
            </a>
          ))}
        </>,
      )}
      {branch(
        'entries',
        NotebookText,
        t('Bitácora', 'Journal', 'Laborbuch'),
        notes.length,
        notes.map((e) => (
          <a className="tree-leaf" href={'#/journal/' + e.id} key={e.id}>
            <span>
              <Stations lab={lab} record={e} />
              {lab.label('title', e.title)}
            </span>
            <small>{kindName[e.kind]}</small>
            <ArrowUpRight />
          </a>
        )),
      )}
      {branch(
        'sources',
        Database,
        t('Fuentes', 'Sources', 'Quellen'),
        sources.length,
        <SourceList lab={lab} studyId={id} browser={browser} rows={sources} />,
      )}
      {branch(
        'files',
        Paperclip,
        t('Archivos', 'Files', 'Dateien'),
        files.length,
        files.map((f) => (
          <div className="tree-file" key={f.id}>
            <a
              className="tree-leaf"
              href={'#/repo/' + id + '/' + (/\.zip$/i.test(f.name) ? f.id : '-/' + f.id)}
            >
              <span>{f.name}</span>
              <ArrowUpRight />
            </a>
            <a
              className="tree-save"
              href={fileUrl(f.id)}
              download={f.name}
              aria-label={t('Descargar ', 'Download ', 'Herunterladen · ') + f.name}
            >
              <Download />
            </a>
          </div>
        )),
      )}
      {files.length > 0 && (
        <a className="tree-child tree-destination" href={'#/repo/' + id}>
          <FolderGit2 />
          {t('Repositorio', 'Repository', 'Repository')}
          <ArrowUpRight />
        </a>
      )}
      {reports.size > 0 && (
        <a className="tree-child tree-destination" href={'#/umf/' + id}>
          <ClipboardList />
          {t('Informe UMF', 'UMF report', 'UMF-Bericht')}
          <ArrowUpRight />
        </a>
      )}
    </div>
  )
}

function TreeRow({ lab, study, browser }: { lab: Lab; study: Study; browser: BrowserState }) {
  const [view, setView] = browser
  const info = lab.progress.get(study.id)!
  const { priority, started } = info
  const open = view.opened === study.id
  const entries = lab.data.entries.filter((e) => e.studyId === study.id).length
  const name = lab.mapText('mapTitle', study.title) || lab.label('title', study.title)
  const hint = info.phase === 'waiting' && priority ? lab.mapText('mapHint', priority.reason) : ''
  const panel = 'tree-info-' + study.id
  return (
    <li>
      <button
        className={'tree-row' + (priority?.focus ? ' tree-focus' : '')}
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setView({ ...view, opened: open ? '' : study.id, cut: '', folder: '' })}
      >
        {priority ? (
          <span
            className="tree-no"
            aria-label={t('Prioridad', 'Priority', 'Priorität') + ' ' + priority.rank}
          >
            {priority.rank}
          </span>
        ) : (
          <FileText className="tree-file-icon" />
        )}
        <span className="tree-name">
          <Stations lab={lab} record={study} />
          {name}
        </span>
        <span className="tree-meta">
          {view.station && !lab.stations(study).includes(view.station) && (
            <span>
              {view.station} · {t('en el contenido', 'in the contents', 'im Inhalt')}
            </span>
          )}
          <OutcomeBadge study={study} />
          {priority?.focus && (
            <span className="tree-flag">
              <Target />
              {t('Foco', 'Focus', 'Fokus')}
            </span>
          )}
          {started && (
            <time dateTime={started} title={dayLabel(started)}>
              {duration(started, lab.today)}
            </time>
          )}
          {hint && <span>{hint}</span>}
          {entries > 0 && (
            <span>
              {entries === 1
                ? t('1 entrada', '1 entry', '1 Eintrag')
                : t(entries + ' entradas', entries + ' entries', entries + ' Einträge')}
            </span>
          )}
        </span>
        <ChevronRight className="tree-arrow" />
      </button>
      <div id={panel} hidden={!open}>
        {open && <Contents lab={lab} study={study} info={info} browser={browser} />}
      </div>
    </li>
  )
}
export function StudyBrowser({ lab, browser }: { lab: Lab; browser: BrowserState }) {
  const [view, setView] = browser
  const { branches, choices } = stationBranches(lab)
  const selected = view.station && branches.get(view.station)
  const studies = selected ? lab.studies.filter((s) => selected.has(s.id)) : lab.studies
  const groups = treeGroups(studies, lab.progress)
  const root = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const item =
      root.current?.querySelector('.tree-links:not([hidden])') ??
      root.current?.querySelector('.tree-row[aria-expanded=true]')
    item?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <section
      className="box tree-box"
      ref={root}
      aria-label={t('Navegador de estudios', 'Study browser', 'Studienübersicht')}
    >
      <div className="tree-head">
        <h2>
          {t('Estudios', 'Studies', 'Studien')}{' '}
          <span>{selected ? studies.length + ' / ' + lab.studies.length : studies.length}</span>
        </h2>
        <time dateTime={lab.today}>{dayLabel(lab.today)}</time>
        <div
          className="tree-switch"
          role="group"
          aria-label={t('Vista de estudios', 'Study view', 'Studienansicht')}
        >
          <button aria-pressed={!view.recent} onClick={() => setView({ ...view, recent: false })}>
            <FolderTree />
            {t('Mapa', 'Map', 'Karte')}
          </button>
          <button aria-pressed={view.recent} onClick={() => setView({ ...view, recent: true })}>
            <History />
            {t('Recientes', 'Recent', 'Zuletzt')}
          </button>
        </div>
      </div>
      {!!choices.length && (
        <div className="station-filter">
          <label htmlFor="tree-station">{t('Estación', 'Station', 'Station')}</label>
          <select
            id="tree-station"
            value={selected ? view.station : ''}
            onChange={(e) =>
              setView({
                ...view,
                station: e.target.value as Station | '',
                opened: '',
                folder: '',
                cut: '',
              })
            }
          >
            <option value="">{t('Todas las estaciones', 'All stations', 'Alle Stationen')}</option>
            {choices.map((code) => (
              <option key={code} value={code}>
                {stationName(code)}
              </option>
            ))}
          </select>
          <small>
            {selected
              ? t(
                  'Incluye estudios con pruebas o informes de esta estación.',
                  'Includes studies with tests or reports for this station.',
                  'Enthält Studien mit Tests oder Berichten zu dieser Station.',
                )
              : t(
                  'Los códigos indican qué pregunta se investiga.',
                  'Codes identify the research question.',
                  'Die Kürzel zeigen die Forschungsfrage.',
                )}
          </small>
        </div>
      )}
      {view.recent ? (
        <Studies list={studies.slice(0, 5)} lab={lab} short />
      ) : (
        groups.map(({ phase, studies }) => {
          const Icon = icons[phase],
            hide = view.collapsed.includes(phase)
          return (
            <div key={phase} className={'tree-group tree-' + phase}>
              <button
                className="tree-toggle"
                aria-controls={'tree-' + phase}
                aria-expanded={!hide}
                onClick={() =>
                  setView({
                    ...view,
                    collapsed: hide
                      ? view.collapsed.filter((p) => p !== phase)
                      : [...view.collapsed, phase],
                  })
                }
              >
                <ChevronRight className="tree-arrow" />
                <Icon />
                {groupName(phase)}
                <span className="tree-count">{studies.length}</span>
              </button>
              <ol hidden={hide} id={'tree-' + phase}>
                {studies.map((study) => (
                  <TreeRow key={study.id} lab={lab} study={study} browser={browser} />
                ))}
              </ol>
            </div>
          )
        })
      )}
      <a className="alllog" href="#/studies">
        {t('Ver todos los estudios', 'View all studies', 'Alle Studien anzeigen')}
        <ArrowRight />
      </a>
    </section>
  )
}
