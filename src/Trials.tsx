import { Stations } from './Stations'
import { useEffect, useRef, useState } from 'react'
import { BookOpenText, ChevronDown, FlaskConical, Lock, MessagesSquare, Link2 } from 'lucide-react'
import type { Entry, Study } from '../shared'
import { LanguagePicker, TrialContent, type Lab } from './components'
import { Readings } from './Readings'
import { author, relative, date, kindName, localizedMarkdown, t, trialLabel } from './data'

type Props = { lab: Lab; study: Study; item?: string }

function TrialRow({
  entry,
  lab,
  number,
  selected,
  expanded,
  toggle,
  count,
}: {
  entry: Entry
  lab: Lab
  number: number
  selected: boolean
  expanded: boolean
  toggle: () => void
  count: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  // Keep a visited thread mounted so folding the row never loses a draft.
  const [visited, setVisited] = useState(expanded)
  useEffect(() => {
    if (expanded) setVisited(true)
  }, [expanded])
  useEffect(() => {
    if (!selected) return
    const frame = requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [selected])
  const id = 'trial-' + entry.id
  const title = lab.label('title', entry.title)
  return (
    <div className="trial-row" ref={ref}>
      <h3>
        <button
          className="trial-toggle"
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={toggle}
        >
          <span className="trial-number">
            {lab.data.reviewer || /^\d+\s*·/.test(title) ? (
              <FlaskConical size={15} aria-hidden />
            ) : (
              String(number).padStart(2, '0')
            )}
          </span>
          <span className="trial-text">
            <strong>
              <Stations lab={lab} record={entry} full={expanded} />
              {title}
            </strong>
            {entry.trialSummary && <span>{localizedMarkdown(entry.trialSummary)}</span>}
          </span>
          <span className="trial-tags">
            <span className={'trial-outcome ' + (entry.trialOutcome ?? 'plain')}>
              {entry.trialOutcome ? trialLabel(entry.trialOutcome) : kindName.experiment}
            </span>
            <span
              className="trial-count"
              aria-label={t('Comentarios', 'Comments', 'Kommentare') + ' · ' + count}
            >
              <MessagesSquare size={16} aria-hidden />
              {count}
            </span>
          </span>
          <ChevronDown className="trial-chevron" size={18} aria-hidden />
        </button>
      </h3>
      <div className="trial-detail" id={id} hidden={!expanded}>
        {(expanded || visited) && (
          <>
            <div className="trial-byline">
              <small>
                {author(entry.author)} · {date(entry.createdAt, true)}
                {entry.revision && t(' · Estudio v', ' · Study v', ' · Studie v') + entry.revision}
              </small>
              <a href={'#/journal/' + entry.id} className="link">
                <Link2 size={15} />
                {t('Enlace a la prueba', 'Test link', 'Link zum Test')}
              </a>
            </div>
            <TrialContent lab={lab} entry={entry} inline />
          </>
        )}
      </div>
    </div>
  )
}

export function Trials({ lab, study, item }: Props) {
  const entries = lab.data.entries
    .filter((e) => e.studyId === study.id && e.kind === 'experiment')
    .reverse()
  const [open, setOpen] = useState(() => new Set(item ? [item] : []))
  useEffect(() => {
    if (item) setOpen((prev) => new Set(prev).add(item))
  }, [item])
  const counts = new Map<string, number>()
  for (const post of lab.data.discussions ?? [])
    counts.set(post.entryId, (counts.get(post.entryId) ?? 0) + 1)
  const allOpen = entries.every((e) => open.has(e.id))
  if (!entries.length)
    return (
      <section className="box trials-empty">
        <FlaskConical aria-hidden size={26} />
        <h2>
          {t(
            'Todavía no hay pruebas en este estudio',
            'No tests yet for this study',
            'Noch keine Tests zu dieser Studie',
          )}
        </h2>
        <p>
          {t(
            'Cada prueba reúne una pregunta, lo que se midió y hasta dónde llega el resultado. Al guardarla se abre un hilo para comentarla y responder.',
            'Each test brings together a question, the measurements and the limits of the result. Saving it opens a thread for comments and replies.',
            'Jeder Test enthält eine Frage, die Messwerte und die Grenzen der Aussage. Beim Speichern entsteht ein eigener Bereich für Kommentare und Antworten.',
          )}
        </p>
      </section>
    )
  return (
    <section className="trials">
      <div className="trials-head">
        <h2>
          {lab.data.reviewer
            ? lab.label('title', study.title)
            : t('Pruebas seleccionadas', 'Selected tests', 'Ausgewählte Tests')}{' '}
          <span>{entries.length}</span>
        </h2>
        <button
          type="button"
          className="link"
          onClick={() => setOpen(new Set(allOpen ? [] : entries.map((e) => e.id)))}
        >
          {allOpen
            ? t('Cerrar todas', 'Collapse all', 'Alle schließen')
            : t('Abrir todas', 'Expand all', 'Alle öffnen')}
        </button>
      </div>
      <p>
        {t(
          'Abrí una prueba para ver los datos, sus límites y la discusión.',
          'Open a test to see the data, limits and discussion.',
          'Öffne einen Test, um Daten, Grenzen und Diskussion zu sehen.',
        )}
      </p>
      <div className="box trial-list">
        {entries.map((entry, i) => (
          <TrialRow
            key={entry.id}
            entry={entry}
            lab={lab}
            number={i + 1}
            selected={entry.id === item}
            expanded={open.has(entry.id)}
            count={counts.get(entry.id) ?? 0}
            toggle={() =>
              setOpen((prev) => {
                const next = new Set(prev)
                if (next.has(entry.id)) next.delete(entry.id)
                else next.add(entry.id)
                return next
              })
            }
          />
        ))}
      </div>
    </section>
  )
}

// Reading grants are independent of the experiments open to discussion.
export function ReviewDesk({ lab, item, showTests }: { lab: Lab; item?: string; showTests: boolean }) {
  const packages = lab.data.readings?.filter((pack) => pack.entries.length) ?? []
  const hasReadings = packages.length > 0
  const hasTests = lab.data.entries.length > 0
  const test = lab.data.entries.some((e) => e.id === item)
  const document = packages.some((pack) => pack.entries.some((e) => e.id === item))
  const viewTests = !hasReadings || (hasTests && (test || showTests))
  const title = t('Pruebas compartidas', 'Shared tests', 'Geteilte Tests')
  return (
    <div className="review-desk">
      <header>
        <strong>
          DOFT <span>Lab</span>
        </strong>
        <a className="link" target="_blank" rel="noopener noreferrer" href="#/glossary">
          <BookOpenText size={16} />
          {t('Glosario', 'Glossary', 'Glossar')}
        </a>
        <LanguagePicker />
      </header>
      <main>
        <div className="trial-count">
          <Lock size={15} />
          {t('Revisión privada', 'Private review', 'Private Begutachtung')} · {author(lab.data.user)}
        </div>
        {hasReadings && hasTests && (
          <nav className="review-sections">
            <a href="#/home" aria-current={!viewTests ? 'page' : undefined}>
              {t('Lecturas', 'Reading', 'Lesestoff')}
            </a>
            <a href="#/trials" aria-current={viewTests ? 'page' : undefined}>
              {title}
            </a>
          </nav>
        )}
        {hasReadings && item && !test && !document && (
          <p role="status">
            {t(
              'El contenido solicitado no está disponible.',
              'The requested content is unavailable.',
              'Der angeforderte Inhalt ist nicht verfügbar.',
            )}
          </p>
        )}
        {!viewTests && <Readings packages={packages} item={item} />}
        {(!hasReadings || hasTests) && (
          <div className="review-tests" hidden={!viewTests}>
            <h1>{title}</h1>
            <p>
              {t(
                'Podés leer y comentar las pruebas seleccionadas. Las respuestas quedan junto a cada prueba.',
                'You can read and discuss selected tests. Replies stay with each test.',
                'Du kannst die ausgewählten Tests lesen und kommentieren. Antworten bleiben beim jeweiligen Test.',
              )}
            </p>
            {!hasReadings && item && !test && (
              <p role="status">
                {t(
                  'Esta prueba no está disponible.',
                  'This test is unavailable.',
                  'Dieser Test ist nicht verfügbar.',
                )}
              </p>
            )}
            {!item && !lab.data.studies.length && (
              <p role="status">
                {t(
                  'Todavía no hay pruebas compartidas.',
                  'No tests shared yet.',
                  'Noch keine Tests geteilt.',
                )}
              </p>
            )}
            {lab.data.studies.map((study) => (
              <Trials key={study.id} lab={lab} study={study} item={test ? item : undefined} />
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

// One link per conversation, irrespective of how many replies arrived.
export function RecentThreads({ lab }: { lab: Lab }) {
  const posts = lab.data.discussions
  if (!posts?.length) return null
  const entries = new Map(lab.data.entries.map((e) => [e.id, e]))
  const last = new Map<string, (typeof posts)[number]>()
  for (let i = posts.length - 1; i >= 0 && last.size < 3; --i) {
    const post = posts[i]
    if (!last.has(post.entryId)) last.set(post.entryId, post)
  }
  return (
    <section className="box recent-threads">
      <div className="boxhead">
        <h2>{t('Discusiones recientes', 'Recent discussions', 'Letzte Diskussionen')}</h2>
      </div>
      {Array.from(last, ([id, post]) => {
        const entry = entries.get(id)
        return (
          entry && (
            <a key={id} className="entry" href={'#/journal/' + id}>
              <MessagesSquare size={17} aria-hidden />
              <div className="flexible">
                <b>
                  <Stations lab={lab} record={entry} />
                  {lab.label('title', entry.title)}
                </b>
                <small>
                  {author(post.author)} · {relative(post.createdAt)}
                </small>
              </div>
            </a>
          )
        )
      })}
    </section>
  )
}
