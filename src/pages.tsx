import { Stations } from './Stations'
import { stationQuery } from '../stations'
import { OutcomeBadge, OutcomeFilters } from './StudyOutcome'
import { Trials, RecentThreads } from './Trials'
import { useState } from 'react'
import {
  ArrowRight,
  ListOrdered,
  Plus,
  ArrowUpRight,
  Pin,
  Pencil,
  History,
  Check,
  CheckCheck,
  Search,
  FileUp,
  NotebookPen,
  CircleCheck,
  ChevronRight,
} from 'lucide-react'
import { kinds, statuses, verdicts, type Study, type Entry } from '../shared'
import {
  trialsName,
  author,
  date,
  kindName,
  locale,
  localizedMarkdown,
  norm,
  statusName,
  t,
  verdictName,
  duration,
  inProgress,
} from './data'
import {
  entryMatches,
  type Lab,
  Studies,
  StudyIcon,
  StatusTag,
  Wave,
  Empty,
  Log,
  Files,
  Markdown,
  signatures,
  pending,
} from './components'

import { FocusCard, PlanEditor, focusName, orderName, unranked } from './Priorities'
import { ideaHistory } from './priorityOrder'
import { StudyBrowser, type BrowserState } from './StudyBrowser'
import { DevelopmentControl } from './Development'
export const labels = {
  get home() {
    return t('Vista general', 'Overview', 'Übersicht')
  },
  get studies() {
    return t('Estudios', 'Studies', 'Studien')
  },
  get pending() {
    return t('Ideas', 'Ideas', 'Ideen')
  },
  get journal() {
    return t('Bitácora', 'Journal', 'Laborbuch')
  },
  get findings() {
    return t('Hallazgos', 'Findings', 'Befunde')
  },
  get sources() {
    return t('Fuentes', 'Sources', 'Quellen')
  },
  get umf() {
    return t('Informe UMF', 'UMF report', 'UMF-Bericht')
  },
  get glossary() {
    return t('Glosario', 'Glossary', 'Glossar')
  },
  get repo() {
    return t('Repositorio', 'Repository', 'Repository')
  },
  get files() {
    return t('Archivos', 'Files', 'Dateien')
  },
}
export type Page = keyof typeof labels
const newStudy = () => t('Nuevo estudio', 'New study', 'Neue Studie'),
  newEntry = () => t('Nueva entrada', 'New entry', 'Neuer Eintrag')

function Create({ page, lab, st }: { lab: Lab; page: Page; st?: Study }) {
  const study = page === 'studies' || !lab.studies.length
  return (
    <button
      className="primary"
      onClick={() =>
        lab.show(
          study
            ? { mode: 'study' }
            : page === 'files'
              ? { mode: 'upload', study: st }
              : { mode: 'entry', study: st, finding: page === 'findings' },
        )
      }
    >
      {study ? (
        <Plus />
      ) : page === 'files' ? (
        <FileUp />
      ) : page === 'journal' ? (
        <NotebookPen />
      ) : (
        <Plus />
      )}
      {study
        ? newStudy()
        : page === 'files'
          ? t('Adjuntar archivo', 'Attach file', 'Datei anhängen')
          : page === 'findings'
            ? t('Nuevo hallazgo', 'New finding', 'Neuer Befund')
            : newEntry()}
    </button>
  )
}
export function Overview({ lab, ideas, browser }: { lab: Lab; ideas: Ideas; browser: BrowserState }) {
  const { data, studies, pinned } = lab
  const first = ideas.plan?.[0]
  const focus = first?.focus ? studies.find((s) => s.id === first.studyId) : undefined
  const featured =
    studies.find((s) => s.id === pinned[0]) ??
    focus ??
    studies.find((s) => s.status === 'active') ??
    studies[0]
  const showFocus = !!focus && focus === featured
  const now = new Date().toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const findingCount = data.entries.filter((e) => e.kind === 'finding').length
  return (
    <>
      <div className="heading">
        <div>
          <h1>{labels.home}</h1>
          <p className="date">{now}</p>
        </div>
        <div className="inline actions">
          {!!featured && (
            <button className="secondary" onClick={() => lab.show({ mode: 'study' })}>
              <Plus />
              {newStudy()}
            </button>
          )}
          <Create page="home" lab={lab} />
        </div>
      </div>
      <div className="overview">
        <div className="major">
          <div className={showFocus ? 'hero current-focus' : 'hero'}>
            <Wave />
            <div className="herotext">
              <div className="eyebrow">
                {featured ? (
                  <>
                    <span className="beam" />
                    {showFocus
                      ? focusName()
                      : t('Estudio destacado', 'Featured study', 'Hervorgehobene Studie')}
                    <Stations lab={lab} record={featured} />
                  </>
                ) : (
                  t('DOFT Lab · Investigación', 'DOFT Lab · Research', 'DOFT Lab · Forschung')
                )}
              </div>
              <h2 className={showFocus ? 'focus-title' : undefined}>
                {featured
                  ? lab.label('title', featured.title)
                  : t('Tu primer estudio', 'Your first study', 'Deine erste Studie')}
              </h2>
              <p>
                {featured
                  ? showFocus && first?.reason
                    ? localizedMarkdown(first.reason)
                    : localizedMarkdown(featured.question)
                        .replace(/[#*_~$`\[\]]/g, '')
                        .slice(0, 200)
                  : t(
                      'Empezá con una pregunta. Podés sumar hipótesis, mediciones y hallazgos a medida que explorás.',
                      'Start with a question. Add hypotheses, measurements and findings as you explore.',
                      'Beginne mit einer Frage. Ergänze im Lauf der Studie Hypothesen, Messungen und Befunde.',
                    )}
              </p>
              {featured ? (
                <div className="hero-links">
                  <a className="openstudy" href={'#/study/' + featured.id}>
                    {showFocus
                      ? t('Abrir propuesta', 'Open proposal', 'Vorschlag öffnen')
                      : t('Abrir estudio', 'Open study', 'Studie öffnen')}
                    <ArrowUpRight size={17} />
                  </a>
                  {showFocus && (
                    <a className="link" href="#/pending">
                      {t('Ver prioridades', 'View priorities', 'Prioritäten ansehen')}
                    </a>
                  )}
                </div>
              ) : (
                <button className="openstudy" onClick={() => lab.show({ mode: 'study' })}>
                  {t('Crear estudio', 'Create study', 'Studie anlegen')}
                  <Plus size={16} />
                </button>
              )}
            </div>
          </div>
          {featured ? (
            <StudyBrowser lab={lab} browser={browser} />
          ) : (
            <section className="box">
              <Empty>
                {t(
                  'Acá vas a encontrar las preguntas que estás investigando.',
                  'Your research questions will appear here.',
                  'Hier erscheinen deine Forschungsfragen.',
                )}
              </Empty>
            </section>
          )}
        </div>
        <aside className="minor">
          {!showFocus && <FocusCard lab={lab} items={ideas.plan ?? []} />}
          <RecentThreads lab={lab} />
          <section className="box recent">
            <div className="boxhead">
              <h2>{t('Bitácora reciente', 'Recent journal', 'Letzte Einträge')}</h2>
              <a className="icon" href="#/journal" aria-label={labels.journal}>
                <ArrowUpRight size={18} />
              </a>
            </div>
            {data.entries.length ? (
              <>
                <Log lab={lab} entries={data.entries.slice(0, 5)} short />
                <a className="alllog" href="#/journal">
                  {t('Ver bitácora completa', 'View full journal', 'Gesamtes Laborbuch öffnen')}
                  <ArrowRight size={15} />
                </a>
              </>
            ) : (
              <Empty
                action={featured ? newEntry() : undefined}
                onAction={() => lab.show({ mode: 'entry' })}
              >
                {t(
                  'Las notas y los resultados de tus estudios aparecerán acá.',
                  'Your research notes and results will appear here.',
                  'Hier erscheinen deine Notizen und Forschungsergebnisse.',
                )}
              </Empty>
            )}
          </section>
          <section className="box totals">
            {(
              [
                ['studies', studies.length],
                ['journal', data.entries.length],
                ['findings', findingCount],
              ] as const
            ).map(([page, n]) => (
              <a key={page} href={'#/' + page}>
                <strong>{n}</strong>
                <span>{page === 'journal' ? t('Entradas', 'Entries', 'Einträge') : labels[page]}</span>
              </a>
            ))}
          </section>
        </aside>
      </div>
    </>
  )
}

type Ideas = ReturnType<typeof ideaHistory>
const ideasTitle = (done: boolean) =>
  done
    ? t('Ideas realizadas', 'Completed ideas', 'Umgesetzte Ideen')
    : t('Ideas pendientes', 'Pending ideas', 'Offene Ideen')

function WorkLink({ lab, entry }: { lab: Lab; entry: Entry }) {
  return (
    <button className="link idea-work" onClick={() => lab.show({ mode: 'read', entry })}>
      {kindName[entry.kind]} · {date(entry.createdAt)} <ArrowUpRight />
    </button>
  )
}

export function PendingIdeas({
  lab,
  ideas,
  done,
  reload,
}: {
  lab: Lab
  ideas: Ideas
  done: boolean
  reload: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const choicesToOrder = lab.studies.filter((s) => ideas.origins.has(s.id) && !ideas.work.has(s.id))
  const [query, setQuery] = useState('')
  const search = norm(query)
  const code = lab.hasStations ? stationQuery(query) : undefined
  const choices = [
    {
      href: '#/pending',
      label: t('Pendientes', 'Pending', 'Offen'),
      count: ideas.pendingCount,
      selected: !done,
    },
    {
      href: '#/pending/done',
      label: t('Realizadas', 'Completed', 'Umgesetzt'),
      count: ideas.origins.size - ideas.pendingCount,
      selected: done,
    },
  ]
  const matches = lab.studies
    .flatMap((study) => {
      const origin = ideas.origins.get(study.id)
      const entry = ideas.work.get(study.id)
      if (!origin || !!entry !== done) return []
      const priority = ideas.priorities.get(study.id)
      if (
        code
          ? !lab.stations(study).includes(code)
          : search &&
            !norm(
              [
                lab.terms('title', study.title),
                lab.terms('topic', study.topic),
                study.question,
                lab.terms('title', origin.title),
                lab.terms('topic', origin.topic),
                author(origin.author),
                priority?.reason,
                lab.terms('title', entry?.title),
              ].join(' '),
            ).includes(search)
      )
        return []
      return [{ study, origin, entry, priority, started: lab.progress.get(study.id)?.started }]
    })
    .sort((a, b) => (a.priority?.rank ?? Infinity) - (b.priority?.rank ?? Infinity))
  const searchHint = t(
    'Buscar por estación, título, origen o tema…',
    'Search by station, title, origin or topic…',
    'Station, Titel, Herkunft oder Thema…',
  )
  return (
    <>
      {editing && ideas.plan && (
        <PlanEditor
          lab={lab}
          initial={ideas.plan}
          choices={choicesToOrder}
          reload={reload}
          close={() => setEditing(false)}
        />
      )}
      <div className="heading idea-heading">
        <h1>{ideasTitle(done)}</h1>
        <div className="inline actions">
          {!done && ideas.pendingCount > 0 && ideas.plan && (
            <button className="secondary" onClick={() => setEditing(true)}>
              <ListOrdered />
              {orderName()}
            </button>
          )}
          <button className="primary" onClick={() => lab.show({ mode: 'study' })}>
            <Plus /> {t('Nueva idea', 'New idea', 'Neue Idee')}
          </button>
        </div>
      </div>
      <p className="idea-rule">
        {done
          ? t(
              'Cada idea enlaza al primer experimento o hallazgo que quedó registrado en el Lab.',
              'Each idea links to the first experiment or finding recorded in the lab.',
              'Jede Idee verweist auf das erste im Labor dokumentierte Experiment oder den ersten Befund.',
            )
          : t(
              'El foco marca la prioridad principal. Para contar los días, abrí una idea y elegí «Iniciar desarrollo». El seguimiento es independiente de las aprobaciones. Las ideas pasan a Realizadas con el primer experimento o hallazgo registrado en el Lab.',
              'Focus marks the top priority. To track days, open an idea and select “Start work”. Tracking is independent of approvals. The first experiment or finding recorded in the lab moves an idea to Completed.',
              'Der Schwerpunkt hat höchste Priorität. Um die Tage zu zählen, öffne eine Idee und wähle „Arbeit beginnen“. Die Zeiterfassung ist unabhängig von Freigaben. Das erste im Labor dokumentierte Experiment oder der erste Befund verschiebt die Idee zu „Umgesetzt“.',
            )}
      </p>
      {!done && !ideas.plan && (
        <p role="alert">
          {t(
            'No se pudo leer el orden guardado.',
            'Unable to read the saved order.',
            'Gespeicherte Reihenfolge konnte nicht gelesen werden.',
          )}
        </p>
      )}
      <section className="box">
        <div className="filters idea-filters">
          <nav aria-label={t('Ideas', 'Ideas', 'Ideen')}>
            {choices.map(({ href, label, count, selected }) => (
              <a key={href} href={href} aria-current={selected ? 'page' : undefined}>
                {label} <span>{count}</span>
              </a>
            ))}
          </nav>
          <div className="filter">
            <Search size={17} />
            <input
              type="search"
              aria-label={searchHint}
              placeholder={searchHint}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        {!matches.length && (
          <Empty>
            {search
              ? t('No se encontraron coincidencias.', 'No matches.', 'Keine Treffer.')
              : done
                ? t(
                    'Todavía no hay ideas realizadas.',
                    'No ideas have been completed yet.',
                    'Bisher wurde keine Idee umgesetzt.',
                  )
                : t('No hay ideas pendientes.', 'No pending ideas.', 'Keine offenen Ideen.')}
          </Empty>
        )}
        {matches.map(({ study, origin, entry, priority, started }, index) => (
          <div key={study.id}>
            {!done && (index === 0 || (!priority && matches[index - 1].priority)) && (
              <h2 className="queue-heading">
                {priority ? t('Orden de trabajo', 'Work order', 'Reihenfolge') : unranked()}
              </h2>
            )}
            <div className={'studyrow idea-row' + (priority?.focus ? ' focus-row' : '')}>
              <a href={'#/study/' + study.id}>
                {priority ? (
                  <span
                    className="priority-n"
                    aria-label={t('Prioridad', 'Priority', 'Priorität') + ' ' + priority.rank}
                  >
                    {priority.rank}
                  </span>
                ) : (
                  <StudyIcon study={study} />
                )}
                <div className="idea-text">
                  {priority?.focus && <strong className="focus-caption">{focusName()}</strong>}
                  <b>
                    <Stations lab={lab} record={study} />
                    {lab.label('title', study.title)}
                  </b>
                  <OutcomeBadge study={study} />
                  {started && !done && (
                    <span className="dev-line">
                      {inProgress()} · {duration(started, lab.today)}
                    </span>
                  )}
                  {priority?.reason && (
                    <span className="priority-reason">{localizedMarkdown(priority.reason)}</span>
                  )}
                  {study.topic && <span>{lab.label('topic', study.topic)}</span>}
                  <small>
                    {t('Origen', 'Origin', 'Ursprung')} · v{origin.revision} · {date(origin.updatedAt)} ·{' '}
                    {author(origin.author)}
                    {origin.title !== study.title && ' · ' + lab.label('title', origin.title)}
                    {origin.topic &&
                      origin.topic !== study.topic &&
                      ' · ' + lab.label('topic', origin.topic)}
                  </small>
                </div>
                <ChevronRight size={16} />
              </a>
              {entry && <WorkLink lab={lab} entry={entry} />}
            </div>
          </div>
        ))}
      </section>
    </>
  )
}

export function Collection({ lab, page, st }: { lab: Lab; page: Page; st?: Study }) {
  const [query, setQuery] = useState('')
  const [option, setOption] = useState('')
  const code = lab.hasStations && page !== 'files' ? stationQuery(query) : undefined
  const match = (s: string) => norm(s).includes(norm(query))
  const studies = lab.studies.filter((s) => !st || s.id === st.id)
  const names = new Map(studies.map((s) => [s.id, lab.terms('title', s.title)]))
  const baseEntries = lab.data.entries.filter(
    (e) => names.has(e.studyId) && (page !== 'findings' || e.kind === 'finding'),
  )
  const baseFiles = lab.data.files.filter((f) => names.has(f.studyId))
  const files = baseFiles.filter((f) => match(f.name + ' ' + names.get(f.studyId)))
  const matchesStudy = (s: Study) => {
    if (option === 'developing') return lab.progress.get(s.id)?.phase === 'developing'
    if (option.startsWith('outcome:'))
      return s.status === 'closed' && option === 'outcome:' + (s.studyOutcome ?? 'unset')
    return !option || s.status === option
  }
  const list = studies.filter(
    (s) =>
      matchesStudy(s) &&
      (code
        ? lab.stations(s).includes(code)
        : match(lab.terms('title', s.title) + ' ' + lab.terms('topic', s.topic) + ' ' + s.question)),
  )
  const matchesEntry = entryMatches(lab, query)
  const entries = baseEntries.filter(
    (e) =>
      (!option || (page === 'findings' ? e.verdict : e.kind) === option) &&
      (matchesEntry(e) || (!code && match(names.get(e.studyId) ?? ''))),
  )
  const full =
    page === 'files' ? baseFiles.length : page === 'studies' ? studies.length : baseEntries.length
  const tab = page === 'files' ? files.length : page === 'studies' ? list.length : entries.length
  return (
    <>
      {!st && (
        <div className="heading">
          <h1>
            {labels[page]} <span className="counter">{full}</span>
          </h1>
          <Create lab={lab} page={page} />
        </div>
      )}
      <section className="box">
        <div className="filters">
          <div className="filter">
            <Search size={17} />
            <input
              type="search"
              placeholder={
                t(
                  'Buscar en ' + labels[page].toLowerCase(),
                  'Search ' + labels[page].toLowerCase(),
                  labels[page] + ' durchsuchen',
                ) + '…'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {page !== 'files' && (
            <select
              value={option}
              aria-label={t('Filtrar', 'Filter', 'Filtern')}
              onChange={(e) => setOption(e.target.value)}
            >
              <option value="">
                {page === 'studies'
                  ? t('Todos los estados', 'All statuses', 'Alle Status')
                  : page === 'journal'
                    ? t('Todos los tipos', 'All types', 'Alle Arten')
                    : t('Todos los resultados', 'All outcomes', 'Alle Ergebnisse')}
              </option>
              {page === 'studies' ? (
                <>
                  <option value="developing">{inProgress()}</option>
                  {statuses.map((s) => (
                    <option value={s} key={s}>
                      {statusName[s]}
                    </option>
                  ))}
                  <OutcomeFilters />
                </>
              ) : page === 'journal' ? (
                kinds.map((k) => (
                  <option value={k} key={k}>
                    {kindName[k]}
                  </option>
                ))
              ) : (
                verdicts.map((v) => (
                  <option key={v} value={v}>
                    {verdictName[v]}
                  </option>
                ))
              )}
            </select>
          )}
        </div>
        {!tab ? (
          <Empty>
            {full
              ? t('No se encontraron coincidencias.', 'No matches.', 'Keine Treffer.')
              : !studies.length
                ? t(
                    'Creá un estudio para empezar.',
                    'Create a study first.',
                    'Lege zuerst eine Studie an.',
                  )
                : t(
                    'Todavía no hay registros en esta sección.',
                    'Nothing here yet.',
                    'Noch keine Inhalte.',
                  )}
          </Empty>
        ) : page === 'studies' ? (
          <Studies list={list} lab={lab} />
        ) : page === 'files' ? (
          <Files files={files} lab={lab} />
        ) : (
          <Log lab={lab} entries={entries} />
        )}
      </section>
    </>
  )
}

export function Details({
  reload,
  lab,
  study: st,
  tab,
  item,
  ideas,
}: {
  lab: Lab
  reload: () => Promise<void>
  study: Study
  tab: string
  item?: string
  ideas: Ideas
}) {
  const idea = ideas.origins.has(st.id)
  const priority = ideas.priorities.get(st.id)
  const work = ideas.work.get(st.id)
  const showApproval = !!st.joint || (!idea && !work && st.status !== 'closed')
  const pinned = lab.pinned.includes(st.id)
  const approvals = signatures(lab, st)
  const approved = approvals.some((a) => a.author === lab.data.user)
  const current = tab === 'trials' || tab === 'files' || tab === 'findings' ? tab : 'journal'
  const entries = lab.data.entries.filter((e) => e.studyId === st.id)
  const totals = {
    journal: entries.length,
    trials: entries.filter((e) => e.kind === 'experiment').length,
    findings: entries.filter((e) => e.kind === 'finding').length,
    files: lab.data.files.filter((f) => f.studyId === st.id).length,
  }
  return (
    <>
      <div className="inline crumbs">
        {idea ? (
          <a href={work ? '#/pending/done' : '#/pending'}>{ideasTitle(!!work)}</a>
        ) : (
          <a href="#/studies">{labels.studies}</a>
        )}
        <ChevronRight size={14} />
        {lab.label('topic', st.topic) || t('Sin tema', 'No topic', 'Ohne Thema')}
      </div>
      <div className="heading">
        <div>
          <Stations lab={lab} record={st} full />
          <h1 id="study-title" tabIndex={-1}>
            {lab.label('title', st.title)}
          </h1>
        </div>
        <div className="inline actions">
          <button
            className={'icon ' + (pinned ? 'pinned' : '')}
            title={pinned ? t('Desfijar', 'Unpin', 'Lösen') : t('Fijar', 'Pin', 'Anheften')}
            onClick={() => lab.pin(st.id)}
          >
            <Pin />
          </button>
          <button className="secondary" onClick={() => lab.show({ mode: 'history', study: st })}>
            <History />
            {t('Historial', 'History', 'Verlauf')}
          </button>
          <button className="secondary" onClick={() => lab.show({ mode: 'study', study: st })}>
            <Pencil />
            {t('Editar', 'Edit', 'Bearbeiten')}
          </button>
        </div>
      </div>
      <section className="box brief">
        <div className="inline">
          <StatusTag study={st} lab={lab} />
          <OutcomeBadge study={st} />
          <small>
            v{st.revision} · {date(st.updatedAt, true)} · {author(st.author)}
          </small>
          {current !== 'trials' && (
            <a href={'#/study/' + st.id + '/trials'} className="link">
              {trialsName()} · {totals.trials} <ArrowUpRight size={15} />
            </a>
          )}
        </div>
        {idea && !work && st.status === 'idea' && (
          <DevelopmentControl lab={lab} study={st} reload={reload} />
        )}
        {current === 'trials' ? (
          <details className="trial-context">
            <summary>
              {t(
                'Pregunta y contexto del estudio',
                'Study question and context',
                'Fragestellung und Kontext',
              )}
            </summary>
            <Markdown value={st.question} />
          </details>
        ) : (
          <Markdown value={st.question} />
        )}
        <div className="inline es-links">
          {totals.files > 0 && (
            <a className="link" href={'#/repo/' + st.id}>
              {labels.repo} <ArrowUpRight size={15} />
            </a>
          )}
          <a className="link" href={'#/sources/' + st.id}>
            {labels.sources} <ArrowUpRight size={15} />
          </a>
          <a className="link" href={'#/umf/' + st.id}>
            {labels.umf} <ArrowUpRight size={15} />
          </a>
        </div>
        {!!st.joint && (
          <p className="agreement">
            {pending(lab, st)
              ? t(
                  `Estudio conjunto · ${approvals.length}/2 aprobaciones. Mientras tanto podés registrar ideas, hipótesis y comentarios.`,
                  `Joint study · ${approvals.length}/2 approvals. Notes, hypotheses and comments are open.`,
                  `Gemeinsame Studie · ${approvals.length}/2 Freigaben. Du kannst bereits Notizen, Hypothesen und Kommentare hinzufügen.`,
                )
              : t(
                  'Estudio conjunto · Acuerdo alcanzado',
                  'Joint study · Agreement reached',
                  'Gemeinsame Studie · Freigegeben',
                )}
          </p>
        )}
        {(work || idea) && (
          <div className="approvals idea-progress">
            {work ? (
              <>
                <span>
                  {t(
                    'Primer experimento o hallazgo',
                    'First experiment or finding',
                    'Erstes Experiment oder erster Befund',
                  )}
                </span>
                <WorkLink lab={lab} entry={work} />
              </>
            ) : priority ? (
              <a href="#/pending" className="focus-detail">
                <strong>
                  {priority.focus
                    ? focusName()
                    : t('Prioridad', 'Priority', 'Priorität') + ' ' + priority.rank}
                </strong>
                {priority.reason && ' · ' + localizedMarkdown(priority.reason)}
              </a>
            ) : (
              <span>
                {t(
                  'Idea sin prioridad asignada. Aún no hay experimentos ni hallazgos registrados en el Lab.',
                  'This idea is unranked. No experiment or finding has been recorded yet.',
                  'Idee ohne Priorität. Ein Experiment oder Befund steht noch aus.',
                )}
              </span>
            )}
          </div>
        )}
        {(showApproval || approvals.length > 0) && (
          <div className="approvals">
            <div className="stamps">
              {!approvals.length ? (
                <small>
                  {t(
                    'Sin aprobaciones para esta versión',
                    'No approvals for this revision',
                    'Noch keine Freigaben für diese Version',
                  )}
                </small>
              ) : (
                approvals.map((a) => (
                  <span className="stamp" key={a.author}>
                    <CheckCheck size={15} />
                    {author(a.author)} · {date(a.createdAt)}
                  </span>
                ))
              )}
            </div>
            {approved ? (
              <span className="link">
                <Check size={17} />
                {t(
                  'Aprobaste esta versión',
                  'You approved this revision',
                  'Du hast diese Version freigegeben',
                )}
              </span>
            ) : (
              showApproval && (
                <button className="link" onClick={() => lab.show({ mode: 'approve', study: st })}>
                  <CircleCheck size={17} />
                  {t('Aprobar versión', 'Approve revision', 'Version freigeben')}
                </button>
              )
            )}
          </div>
        )}
      </section>
      <div className="heading tabs">
        <nav>
          {(['journal', 'trials', 'findings', 'files'] as const).map((k) => (
            <a
              key={k}
              aria-current={k === current ? 'page' : undefined}
              className={k === current ? 'selected' : ''}
              href={'#/study/' + st.id + '/' + k}
            >
              {k === 'trials' ? trialsName() : labels[k]} <small>{totals[k]}</small>
            </a>
          ))}
        </nav>
        {current === 'trials' ? (
          <button
            className="primary"
            onClick={() => lab.show({ mode: 'entry', study: st, trial: true })}
          >
            <Plus />
            {t('Nueva prueba', 'New test', 'Neuer Test')}
          </button>
        ) : (
          <Create lab={lab} page={current} st={st} />
        )}
      </div>
      {current === 'trials' ? (
        <Trials lab={lab} study={st} item={item} />
      ) : (
        <Collection key={current} lab={lab} st={st} page={current} />
      )}
    </>
  )
}
