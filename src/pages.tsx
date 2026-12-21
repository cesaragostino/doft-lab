import { useState } from 'react'
import {
  ArrowRight,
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
import { kinds, statuses, verdicts, type Study } from '../shared'
import { author, date, kindName, locale, norm, statusName, t, verdictName } from './data'
import {
  type Lab,
  Studies,
  StatusTag,
  Wave,
  Empty,
  Log,
  Files,
  Markdown,
  signatures,
  pending,
} from './components'

export const labels = {
  home: t('Vista general', 'Overview'),
  studies: t('Estudios', 'Studies'),
  journal: t('Bitácora', 'Journal'),
  findings: t('Hallazgos', 'Findings'),
  files: t('Archivos', 'Files'),
}
export type Page = keyof typeof labels
const newStudy = t('Nuevo estudio', 'New study'),
  newEntry = t('Nueva entrada', 'New entry')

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
        ? newStudy
        : page === 'files'
          ? t('Adjuntar archivo', 'Attach file')
          : page === 'findings'
            ? t('Nuevo hallazgo', 'New finding')
            : newEntry}
    </button>
  )
}
export function Overview({ lab }: { lab: Lab }) {
  const { data, studies, pinned } = lab
  const featured =
    studies.find((s) => s.id === pinned[0]) ?? studies.find((s) => s.status === 'active') ?? studies[0]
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
              {newStudy}
            </button>
          )}
          <Create page="home" lab={lab} />
        </div>
      </div>
      <div className="overview">
        <div className="major">
          <div className="hero">
            <Wave />
            <div className="herotext">
              <div className="eyebrow">
                {featured ? (
                  <>
                    <span className="beam" />
                    {t('Estudio destacado', 'Featured study')}
                  </>
                ) : (
                  t('DOFT Lab · Investigación', 'DOFT Lab · Research')
                )}
              </div>
              <h2>{featured?.title ?? t('Tu primer estudio', 'Your first study')}</h2>
              <p>
                {featured
                  ? featured.question.replace(/[#*_~$`\[\]]/g, '').slice(0, 200)
                  : t(
                      'Empezá con una pregunta. Podés sumar hipótesis, mediciones y hallazgos a medida que explorás.',
                      'Start with a question. Add hypotheses, measurements and findings as you explore.',
                    )}
              </p>
              {featured ? (
                <a className="openstudy" href={'#/study/' + featured.id}>
                  {t('Abrir estudio', 'Open study')}
                  <ArrowUpRight size={17} />
                </a>
              ) : (
                <button className="openstudy" onClick={() => lab.show({ mode: 'study' })}>
                  {t('Crear estudio', 'Create study')}
                  <Plus size={16} />
                </button>
              )}
            </div>
          </div>
          <section className="box">
            <div className="boxhead">
              <h2>{t('Estudios recientes', 'Recent studies')}</h2>
              <a href="#/studies" className="link">
                {t('Ver todos', 'View all')}
                <ArrowRight />
              </a>
            </div>
            {featured ? (
              <Studies list={studies.slice(0, 5)} lab={lab} short />
            ) : (
              <Empty>
                {t(
                  'Acá vas a encontrar las preguntas que estás investigando.',
                  'Your research questions will appear here.',
                )}
              </Empty>
            )}
          </section>
        </div>
        <aside className="minor">
          <section className="box recent">
            <div className="boxhead">
              <h2>{t('Bitácora reciente', 'Recent journal')}</h2>
              <a className="icon" href="#/journal" aria-label={labels.journal}>
                <ArrowUpRight size={18} />
              </a>
            </div>
            {data.entries.length ? (
              <>
                <Log lab={lab} entries={data.entries.slice(0, 5)} short />
                <a className="alllog" href="#/journal">
                  {t('Ver bitácora completa', 'View full journal')}
                  <ArrowRight size={15} />
                </a>
              </>
            ) : (
              <Empty
                action={featured ? newEntry : undefined}
                onAction={() => lab.show({ mode: 'entry' })}
              >
                {t(
                  'Las notas y los resultados de tus estudios aparecerán acá.',
                  'Your research notes and results will appear here.',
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
                <span>{page === 'journal' ? t('Entradas', 'Entries') : labels[page]}</span>
              </a>
            ))}
          </section>
        </aside>
      </div>
    </>
  )
}

export function Collection({ lab, page, st }: { lab: Lab; page: Page; st?: Study }) {
  const [query, setQuery] = useState('')
  const [option, setOption] = useState('')
  const match = (s: string) => norm(s).includes(norm(query))
  const studies = lab.studies.filter((s) => !st || s.id === st.id)
  const names = new Map(studies.map((s) => [s.id, s.title]))
  const baseEntries = lab.data.entries.filter(
    (e) => names.has(e.studyId) && (page !== 'findings' || e.kind === 'finding'),
  )
  const baseFiles = lab.data.files.filter((f) => names.has(f.studyId))
  const files = baseFiles.filter((f) => match(f.name + ' ' + names.get(f.studyId)))
  const list = studies.filter(
    (s) => (!option || s.status === option) && match(s.title + ' ' + s.topic + ' ' + s.question),
  )
  const entries = baseEntries.filter(
    (e) =>
      (!option || (page === 'findings' ? e.verdict : e.kind) === option) &&
      match(e.title + ' ' + e.body + ' ' + names.get(e.studyId)),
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
              placeholder={t('Buscar en ', 'Search ') + labels[page].toLowerCase() + '…'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {page !== 'files' && (
            <select
              value={option}
              aria-label={t('Filtrar', 'Filter')}
              onChange={(e) => setOption(e.target.value)}
            >
              <option value="">
                {page === 'studies'
                  ? t('Todos los estados', 'All statuses')
                  : page === 'journal'
                    ? t('Todos los tipos', 'All types')
                    : t('Todos los resultados', 'All outcomes')}
              </option>
              {page === 'studies'
                ? statuses.map((s) => (
                    <option value={s} key={s}>
                      {statusName[s]}
                    </option>
                  ))
                : page === 'journal'
                  ? kinds.map((k) => (
                      <option value={k} key={k}>
                        {kindName[k]}
                      </option>
                    ))
                  : verdicts.map((v) => (
                      <option key={v} value={v}>
                        {verdictName[v]}
                      </option>
                    ))}
            </select>
          )}
        </div>
        {!tab ? (
          <Empty>
            {full
              ? t('No se encontraron coincidencias.', 'No matches.')
              : !studies.length
                ? t('Creá un estudio para empezar.', 'Create a study first.')
                : t('Todavía no hay registros en esta sección.', 'Nothing here yet.')}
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

export function Details({ lab, study: st, tab }: { lab: Lab; study: Study; tab: string }) {
  const pinned = lab.pinned.includes(st.id)
  const approvals = signatures(lab, st)
  const approved = approvals.some((a) => a.author === lab.data.user)
  const current: Page = tab === 'files' || tab === 'findings' ? tab : 'journal'
  const entries = lab.data.entries.filter((e) => e.studyId === st.id)
  const totals = {
    journal: entries.length,
    findings: entries.filter((e) => e.kind === 'finding').length,
    files: lab.data.files.filter((f) => f.studyId === st.id).length,
  }
  return (
    <>
      <div className="inline crumbs">
        <a href="#/studies">{labels.studies}</a>
        <ChevronRight size={14} />
        {st.topic || t('Sin tema', 'No topic')}
      </div>
      <div className="heading">
        <h1>{st.title}</h1>
        <div className="inline actions">
          <button
            className={'icon ' + (pinned ? 'pinned' : '')}
            title={pinned ? t('Desfijar', 'Unpin') : t('Fijar', 'Pin')}
            onClick={() => lab.pin(st.id)}
          >
            <Pin />
          </button>
          <button className="secondary" onClick={() => lab.show({ mode: 'history', study: st })}>
            <History />
            {t('Historial', 'History')}
          </button>
          <button className="secondary" onClick={() => lab.show({ mode: 'study', study: st })}>
            <Pencil />
            {t('Editar', 'Edit')}
          </button>
        </div>
      </div>
      <section className="box brief">
        <div className="inline">
          <StatusTag study={st} lab={lab} />
          <small>
            v{st.revision} · {date(st.updatedAt, true)} · {author(st.author)}
          </small>
        </div>
        <Markdown value={st.question} />
        {!!st.joint && (
          <p className="agreement">
            {pending(lab, st)
              ? t(
                  `Estudio conjunto · ${approvals.length}/2 aprobaciones. Mientras tanto podés registrar ideas, hipótesis y comentarios.`,
                  `Joint study · ${approvals.length}/2 approvals. Notes, hypotheses and comments are open.`,
                )
              : t('Estudio conjunto · Acuerdo alcanzado', 'Joint study · Agreement reached')}
          </p>
        )}
        <div className="approvals">
          <div className="stamps">
            {!approvals.length ? (
              <small>{t('Sin aprobaciones para esta versión', 'No approvals for this revision')}</small>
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
              {t('Aprobaste esta versión', 'You approved this revision')}
            </span>
          ) : (
            <button className="link" onClick={() => lab.show({ mode: 'approve', study: st })}>
              <CircleCheck size={17} />
              {t('Aprobar versión', 'Approve revision')}
            </button>
          )}
        </div>
      </section>
      <div className="heading tabs">
        <nav>
          {(['journal', 'findings', 'files'] as const).map((k) => (
            <a key={k} className={k === current ? 'selected' : ''} href={'#/study/' + st.id + '/' + k}>
              {labels[k]} <small>{totals[k]}</small>
            </a>
          ))}
        </nav>
        <Create lab={lab} page={current} st={st} />
      </div>
      <Collection key={current} lab={lab} st={st} page={current} />
    </>
  )
}
