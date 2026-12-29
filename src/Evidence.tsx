import { Stations } from './Stations'
import { useEffect, useState, type FormEvent } from 'react'
import { Plus, Link2, ChevronRight, ClipboardCheck } from 'lucide-react'
import {
  clock,
  clockFields,
  sourceFields,
  assessmentFields,
  outcomes,
  type Assessment,
  type Source,
  type SourceFields,
} from '../evidence'
import type { Entry, Study } from '../shared'
import { Modal, type Lab, Empty, Markdown } from './components'
import { t, author, date, norm, request, errorMessage, verdictName } from './data'
import { evidenceLabels, formatNumber, protocol } from './evidenceLabels'
import { TimeComparison, timeKey } from './TimeComparison'
import { SourceDownloads, RecordDownload } from './SourceDownloads'
import './evidence.css'

type View = {
  lab: Lab
  page: 'sources' | 'umf'
  reload: () => Promise<void>
  studyId?: string
  sourceId?: string
}
type Dialog =
  | { mode: 'source' }
  | { mode: 'link'; source: Source }
  | { mode: 'review'; entry: Entry; latest?: Assessment; version: string }
const number = (v: string) => formatNumber(v, t)
const sourceTitle = () => t('Nueva fuente', 'New source', 'Neue Quelle')
const reviewTitle = () => t('Evaluar pronóstico', 'Assess forecast', 'Prognose bewerten')
const linkTitle = () => t('Vincular a estudio', 'Link to study', 'Mit Studie verknüpfen')
const studyName = (lab: Lab, id: string, rev: number | null) => {
  const study = [...lab.studies, ...lab.data.history].find((s) => s.id === id && s.revision === rev)
  return (
    lab.label('title', study?.title ?? lab.studies.find((x) => x.id === id)?.title) +
    ' · ' +
    (rev ? t('Estudio v', 'Study v', 'Studie v') + rev : t('Sin versión', 'Unversioned', 'Ohne Version'))
  )
}
const linked = (lab: Lab, v: Source, st: Study) =>
  lab.data.sourceLinks.some(
    (l) => l.sourceId === v.id && l.studyId === st.id && l.revision === st.revision,
  )
function Time({ v }: { v: SourceFields }) {
  const c = clock(v)
  const l = evidenceLabels(t)
  return (
    c && (
      <div className={'stamp-grid' + (c.within ? '' : ' out')}>
        <div>
          {l.nominal}
          <b>
            {number(v.nominal)} {v.unit}
          </b>
        </div>
        <div>
          {l.actual}
          <b>
            {number(c.actual)} {v.unit}
          </b>
        </div>
        <div>
          Δ · {c.within ? l.within : l.outside}
          <b>
            {number(c.delta)} {v.unit}
          </b>
        </div>
        <div>
          {l.spacing}
          <b>
            {number(c.spacing)} {v.unit}
          </b>
        </div>
      </div>
    )
  )
}
function EvidenceDialog({
  lab,
  reload,
  dialog,
  close,
  saved,
  studyId,
}: View & {
  dialog: Dialog
  close: () => void
  saved: (d: Dialog, values: Record<string, string>) => void
}) {
  const l = evidenceLabels(t)
  const current = dialog.mode === 'review' ? dialog.latest : undefined
  const [result, setResult] = useState<Assessment['result']>(current?.result ?? 'untested')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [timed, setTimed] = useState(false)
  const [reading, read] = useState({} as SourceFields)
  const choices =
    dialog.mode === 'link' ? lab.studies.filter((st) => !linked(lab, dialog.source, st)) : []
  const [versions] = useState(lab.data.assessments)
  const [targets] = useState(choices)
  const getValues = (form: HTMLFormElement) => {
    const v = Object.fromEntries(Array.from(new FormData(form), ([k, val]) => [k, String(val).trim()]))
    if (dialog.mode === 'source') {
      for (const k of ['nominal', 'step', 'tolerance']) if (v[k]) v[k] = v[k].replace(',', '.')
      v.sha256 = v.sha256?.toLowerCase() || ''
    }
    return v
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const v = getValues(e.currentTarget)
    setBusy(true)
    try {
      if (dialog.mode === 'source') {
        if (timed && !clock(v as SourceFields)) {
          setError(
            t(
              'Usá ticks enteros, un paso positivo y hasta 12 decimales, sin separadores de miles.',
              'Use whole ticks, a positive step and up to 12 decimal places, without grouping.',
              'Ganze Ticks, positive Schrittweite und bis zu 12 Nachkommastellen ohne Tausendertrennzeichen eingeben.',
            ),
          )
          return
        }
        await request('sources', 'POST', v)
      }
      if (dialog.mode === 'link') {
        const study = targets.find((s) => s.id === v.studyId)!
        await request('source-links', 'POST', {
          sourceId: dialog.source.id,
          studyId: study.id,
          revision: study.revision,
        })
      }
      if (dialog.mode === 'review') {
        const edition =
          versions.filter((a) => a.entryId === dialog.entry.id && a.umfVersion === v.umfVersion).length +
          1
        await request('assessments', 'POST', { ...v, result, entryId: dialog.entry.id, edition })
      }
      saved(dialog, v)
      try {
        await reload()
        lab.notify(t('Guardado', 'Saved', 'Gespeichert'))
      } catch {
        lab.notify(
          t(
            'Guardado. Actualizá la vista.',
            'Saved. Refresh the page.',
            'Gespeichert. Ansicht aktualisieren.',
          ),
        )
      }
    } catch (err) {
      setError(errorMessage((err as Error).message))
    } finally {
      setBusy(false)
    }
  }
  const input = (key: keyof SourceFields | keyof typeof assessmentFields, required = true) => {
    const limits = { ...sourceFields, ...assessmentFields }
    const props = {
      name: key,
      maxLength: limits[key],
      required,
      defaultValue:
        dialog.mode === 'review'
          ? key === 'umfVersion'
            ? dialog.version
            : current?.[key as keyof typeof assessmentFields]
          : '',
    }
    return (
      <label key={key}>
        {l[key]}
        {!required ? ' ' + t('(opcional)', '(optional)', '(optional)') : ''}
        {key === 'method' || key === 'claim' || key === 'reason' ? (
          <textarea {...props} />
        ) : (
          <input {...props} pattern={key === 'sha256' ? '[0-9a-fA-F]{64}' : undefined} />
        )}
      </label>
    )
  }
  return (
    <Modal
      wide
      withLanguage
      close={() => {
        if (!busy) close()
      }}
      title={
        dialog.mode === 'source' ? sourceTitle() : dialog.mode === 'review' ? reviewTitle() : linkTitle()
      }
    >
      <form
        className="ev-form"
        onSubmit={submit}
        onInput={(e) => {
          if (timed) read(getValues(e.currentTarget) as SourceFields)
        }}
      >
        <div className="pad fields">
          {dialog.mode === 'source' ? (
            <>
              <div className="ev-fields">
                {input('name')}
                {input('sourceVersion')}
              </div>
              {input('locator')}
              {input('method')}
              {input('sha256', false)}
              <label className="ev-check">
                <input
                  type="checkbox"
                  checked={timed}
                  onChange={(e) => {
                    setTimed(e.target.checked)
                    read({} as SourceFields)
                  }}
                />
                {t(
                  'Esta medición tiene un reloj de simulación',
                  'This measurement has a simulation clock',
                  'Diese Messung hat eine Simulationszeit',
                )}
              </label>
              {timed && (
                <>
                  <p>
                    {t(
                      'El tiempo efectivo se calcula con los ticks absolutos. Conservá los decimales de la fuente.',
                      'Recorded time is calculated from absolute ticks. Keep the precision of the source.',
                      'Die Messzeit ergibt sich aus den absoluten Ticks. Die Nachkommastellen der Quelle beibehalten.',
                    )}
                  </p>
                  <div className="ev-fields">{clockFields.map((k) => input(k))}</div>
                  <Time v={reading} />
                </>
              )}
            </>
          ) : dialog.mode === 'link' ? (
            <>
              <b>
                {lab.sourceName(dialog.source)} · {dialog.source.sourceVersion}
              </b>
              <p>{lab.label('locator', dialog.source.locator)}</p>
              <label>
                {t('Estudio y versión', 'Study and revision', 'Studie und Version')}
                <select
                  name="studyId"
                  required
                  defaultValue={targets.some((x) => x.id === studyId) ? studyId : ''}
                >
                  <option value="">{t('Elegir estudio', 'Choose a study', 'Studie wählen')}</option>
                  {targets.map((st) => (
                    <option key={st.id} value={st.id}>
                      {lab.label('title', st.title)} · v{st.revision}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <div>
                <small>{studyName(lab, dialog.entry.studyId, dialog.entry.revision)}</small>
                <h3>{lab.label('title', dialog.entry.title)}</h3>
              </div>
              <div className="ev-fields">
                {input('umfVersion')}
                <label>
                  {t('Resultado del pronóstico', 'Forecast outcome', 'Prognoseergebnis')}
                  <select
                    name="result"
                    value={result}
                    onChange={(e) => setResult(e.target.value as Assessment['result'])}
                  >
                    {outcomes.map((x) => (
                      <option key={x} value={x}>
                        {l[x]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {input('claim')}
              {result === 'untested' ? (
                <p>
                  {t(
                    'Para una lectura retrospectiva, explicá qué falta para evaluar el pronóstico.',
                    'For retrospective work, state what is missing for a forecast test.',
                    'Bei einer rückblickenden Analyse angeben, was zur Prüfung der Prognose fehlt.',
                  )}
                </p>
              ) : (
                <>{protocol.map((k) => input(k))}</>
              )}
              {input('reason')}
              <small>
                {t(
                  'Se conserva cada evaluación por hallazgo y versión de UMF. El resultado del Lab queda intacto.',
                  'Every assessment is preserved by finding and UMF version. The lab result stays unchanged.',
                  'Jede Bewertung wird nach Befund und UMF-Version gespeichert. Das Laborergebnis bleibt unverändert.',
                )}
              </small>
            </>
          )}
        </div>
        <footer>
          {error && <span role="alert">{error}</span>}
          <button type="button" className="secondary" onClick={close} disabled={busy}>
            {t('Cancelar', 'Cancel', 'Abbrechen')}
          </button>
          <button className="primary" disabled={busy}>
            {t('Guardar', 'Save', 'Speichern')}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
function AssessmentRow({ a, lab }: { a: Assessment; lab: Lab }) {
  const { label } = lab
  const l = evidenceLabels(t)
  return (
    <section className="ev-assessment">
      <div className="ev-row">
        <strong>
          <Stations lab={lab} record={a} />
          {l[a.result]}
        </strong>
        <small>
          UMF {a.umfVersion} · #{a.edition} · {date(a.createdAt, true)} · {author(a.author)}
        </small>
      </div>
      <p>{label('claim', a.claim)}</p>
      {protocol.some((k) => a[k]) && (
        <dl>
          {protocol.map(
            (k) =>
              a[k] && (
                <div key={k}>
                  <dt>{l[k]}</dt>
                  <dd>{label(k, a[k])}</dd>
                </div>
              ),
          )}
        </dl>
      )}
      <p>
        <b>{l.reason}</b>
        <br />
        {label('reason', a.reason)}
      </p>
    </section>
  )
}
function Report({
  lab,
  studyId,
  version,
  change,
  edit,
}: {
  lab: Lab
  studyId?: string
  version: string
  change: (v: string) => void
  edit: (v: Dialog) => void
}) {
  const l = evidenceLabels(t)
  const { entries, assessments } = lab.data
  const versions = [...new Set(assessments.map((a) => a.umfVersion))]
  const selected = version || versions[0] || ''
  const rows = entries
    .filter((e) => e.kind === 'finding' && (!studyId || e.studyId === studyId))
    .map((entry) => {
      const [latest, ...previous] = assessments
        .filter((a) => a.entryId === entry.id && a.umfVersion === selected)
        .sort((a, b) => b.edition - a.edition)
      return { entry, latest, previous }
    })
  return (
    <>
      <div className="ev-row">
        <p className="ev-intro">
          {t(
            'Cada hallazgo conserva su lectura del Lab. El balance cuenta la última evaluación de cada hallazgo para la versión elegida.',
            'Each finding retains its lab interpretation. The totals count the latest assessment per finding for the selected version.',
            'Die Laborbefunde bleiben erhalten. Für die gewählte Version zählt die jeweils letzte Bewertung pro Befund.',
          )}
        </p>
        <label>
          {l.umfVersion}
          <select value={selected} disabled={!versions.length} onChange={(e) => change(e.target.value)}>
            {!versions.length && <option>—</option>}
            {versions.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="box ev-totals">
        {([...outcomes, 'pending'] as const).map((status) => (
          <div key={status}>
            <strong>{rows.filter((r) => (r.latest?.result ?? 'pending') === status).length}</strong>
            {l[status]}
          </div>
        ))}
      </div>
      {!rows.length && (
        <Empty
          action={t('Ver hallazgos', 'View findings', 'Zu den Befunden')}
          onAction={() => lab.go('/findings')}
        >
          {t(
            'Al registrar un hallazgo, aparecerá acá para su revisión.',
            'Findings will appear here for review.',
            'Neue Befunde erscheinen hier zur Prüfung.',
          )}
        </Empty>
      )}
      {rows.map(({ entry: e, latest, previous }) => (
        <article className="box ev-item" key={e.id}>
          <div className="ev-row">
            <a className="link" href={'#/study/' + e.studyId + '/findings'}>
              {studyName(lab, e.studyId, e.revision)}
              <ChevronRight size={15} />
            </a>
            <button
              className="secondary"
              onClick={() => edit({ mode: 'review', entry: e, latest, version: selected })}
            >
              <ClipboardCheck size={16} />
              {latest ? t('Nueva evaluación', 'New assessment', 'Neue Bewertung') : reviewTitle()}
            </button>
          </div>
          <h2>
            <Stations lab={lab} record={e} />
            {lab.label('title', e.title)}
          </h2>
          <details>
            <summary>
              {t('Lectura del Lab', 'Lab interpretation', 'Laborbefund')} · {verdictName[e.verdict!]}
            </summary>
            <Markdown value={e.body} />
          </details>
          {latest ? (
            <AssessmentRow lab={lab} a={latest} />
          ) : (
            <p>
              {l.pending}
              {selected ? ' · UMF ' + selected : ''}
            </p>
          )}
          {!!previous.length && (
            <details>
              <summary>
                {t('Evaluaciones anteriores', 'Previous assessments', 'Frühere Bewertungen')} ·{' '}
                {previous.length}
              </summary>
              {previous.map((a) => (
                <AssessmentRow lab={lab} key={a.id} a={a} />
              ))}
            </details>
          )}
        </article>
      ))}
    </>
  )
}
function SourceCard({
  lab,
  source: s,
  link,
  expanded = false,
}: {
  lab: Lab
  source: Source
  link?: () => void
  expanded?: boolean
}) {
  const l = evidenceLabels(t)
  const { sourceLinks } = lab.data
  return (
    <article className={expanded ? 'ev-item' : 'box ev-item'}>
      <div className="ev-row">
        <h2>
          {lab.sourceName(s)} · {s.sourceVersion}
        </h2>
        {link && lab.studies.some((x) => !linked(lab, s, x)) && (
          <button className="secondary" onClick={link}>
            <Link2 size={16} />
            {linkTitle()}
          </button>
        )}
      </div>
      <p>{lab.label('locator', s.locator)}</p>
      <Time v={s} />
      <p>{lab.sourceMethod(s)}</p>
      <details open={expanded}>
        <summary>
          {t('Procedencia', 'Provenance', 'Herkunft')} · {date(s.createdAt)}
        </summary>
        <dl>
          {lab.sourceName(s) !== s.name && (
            <div>
              <dt>{t('Nombre original', 'Original name', 'Originalname')}</dt>
              <dd>{s.name}</dd>
            </div>
          )}
          {clockFields.map(
            (k) =>
              s[k] && (
                <div key={k}>
                  <dt>{l[k]}</dt>
                  <dd>{k === 'unit' ? s[k] : number(s[k])}</dd>
                </div>
              ),
          )}
        </dl>
        <small>
          {author(s.author)} · {s.id}
          {s.sha256 && (
            <>
              <br />
              SHA-256 · {s.sha256}
            </>
          )}
        </small>
      </details>
      <div className="ev-links">
        {!expanded && <RecordDownload source={s} />}
        {sourceLinks
          .filter((a) => a.sourceId === s.id)
          .map((a) => (
            <a key={a.studyId + '/' + a.revision} href={'#/study/' + a.studyId} className="link">
              <Link2 size={14} />
              {studyName(lab, a.studyId, a.revision)}
            </a>
          ))}
      </div>
    </article>
  )
}

export function EvidencePage(props: View) {
  const { lab, page, studyId, sourceId } = props
  const [dialog, edit] = useState<Dialog>()
  const [detail, inspect] = useState<Source>()
  const [version, change] = useState('')
  const [query, search] = useState('')
  const [cut, selectCut] = useState<string>()
  const [all, showAll] = useState(!studyId)
  const { sources, sourceLinks } = lab.data
  const st = lab.studies.find((s) => s.id === studyId)
  // The catalogue includes links to every revision of this study. An external
  // selection must belong to that same set even if "Include other sources" was on.
  const linkedIds = new Set(sourceLinks.filter((l) => l.studyId === studyId).map((l) => l.sourceId))
  const requested = page === 'sources' && sourceId
  const target =
    requested && st && linkedIds.has(sourceId) ? sources.find((s) => s.id === sourceId) : undefined
  const catalogue = st ? '#/sources/' + st.id : '#/sources'
  useEffect(() => {
    inspect(target)
    if (!target) return
    search('')
    showAll(false)
    selectCut(timeKey(target.nominal, target.unit))
  }, [target])
  if (requested && !target) {
    return (
      <section className="box ev-source-missing" role="alert">
        <h2>{t('Fuente no disponible', 'Source unavailable', 'Quelle nicht verfügbar')}</h2>
        <p>
          {t(
            'No se encontró esa fuente entre las vinculadas al estudio.',
            'This source was not found among the sources linked to the study.',
            'Diese Quelle wurde unter den mit der Studie verknüpften Quellen nicht gefunden.',
          )}
        </p>
        <button className="link" onClick={() => window.location.replace(catalogue)}>
          {t('Abrir catálogo de fuentes', 'Open source catalogue', 'Quellenkatalog öffnen')}
          <ChevronRight size={15} />
        </button>
      </section>
    )
  }
  const term = norm(query)
  const list = sources.filter(
    (s) =>
      (all || linkedIds.has(s.id)) &&
      (!term ||
        norm(
          [
            lab.sourceTerms(s),
            s.sourceVersion,
            s.nominal,
            number(s.nominal),
            s.tick,
            s.unit,
            lab.terms('locator', s.locator),
            s.sha256,
          ].join(' '),
        ).includes(term)),
  )
  return (
    <div className="ev">
      {st && (
        <div className="ev-row">
          <a className="link" href={'#/study/' + st.id}>
            {lab.label('title', st.title)}
          </a>
          <a className="link" href={'#/' + page}>
            {t('Todos los estudios', 'All studies', 'Alle Studien')}
          </a>
        </div>
      )}
      <div className="heading">
        <h1>
          {page === 'sources'
            ? t('Catálogo de fuentes', 'Source catalogue', 'Quellenkatalog')
            : t('Informe de pronóstico UMF', 'UMF forecast report', 'UMF-Prognosebericht')}
        </h1>
        {page === 'sources' && (
          <button className="primary" onClick={() => edit({ mode: 'source' })}>
            <Plus />
            {sourceTitle()}
          </button>
        )}
      </div>
      {page === 'umf' ? (
        <Report lab={lab} studyId={studyId} version={version} change={change} edit={edit} />
      ) : (
        <>
          {sources.some((s) => (all || linkedIds.has(s.id)) && lab.sourceName(s) !== s.name) && (
            <p className="gl-reading-note">
              {t(
                'Los nombres identifican las redes. Los CSV conservan los rótulos originales.',
                'Source names identify the networks. CSV files retain their original labels.',
                'Die Namen bezeichnen die Netzwerke. CSV-Dateien enthalten die ursprünglichen Bezeichnungen.',
              )}{' '}
              <a href="#/glossary/networks">
                {t('Redes y métodos', 'Networks and methods', 'Netzwerke und Methoden')}
              </a>
            </p>
          )}
          <SourceDownloads lab={lab} studyId={studyId} rows={list} filtered={!!term} />
          <div className="ev-row">
            <input
              className="ev-query"
              type="search"
              aria-label={t('Buscar fuentes', 'Search sources', 'Quellen durchsuchen')}
              placeholder={t(
                'Buscar por fuente, versión, archivo o fecha…',
                'Find source, version, file or time…',
                'Quelle, Version, Datei oder Zeitpunkt suchen…',
              )}
              value={query}
              onChange={(e) => {
                search(e.target.value)
                selectCut(e.target.value.trim() ? '' : undefined)
              }}
            />
            {st && (
              <label className="ev-check">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => {
                    showAll(e.target.checked)
                    selectCut(term ? '' : undefined)
                  }}
                />
                {t('Incluir otras fuentes', 'Include other sources', 'Weitere Quellen anzeigen')}
              </label>
            )}
          </div>
          {!list.length && (
            <Empty>
              {t(
                'Sin fuentes para esta selección.',
                'No sources for this selection.',
                'Keine Quellen für diese Auswahl.',
              )}
            </Empty>
          )}
          <TimeComparison
            inspect={inspect}
            sourceName={(s) => lab.sourceName(s)}
            sources={list}
            selected={cut}
            select={selectCut}
          >
            {(s) => (
              <SourceCard
                key={s.id}
                lab={lab}
                source={s}
                link={() => edit({ mode: 'link', source: s })}
              />
            )}
          </TimeComparison>
        </>
      )}
      {detail && (
        <Modal
          wide
          withLanguage
          title={t('Detalle de la fuente', 'Source details', 'Quellendetails')}
          close={() => {
            inspect(undefined)
            // Preserve this time point and let Back return directly to the map.
            if (target) window.location.replace(catalogue)
          }}
        >
          <SourceCard lab={lab} source={detail} expanded />
          <footer>
            <small>
              {t(
                'El CSV contiene el registro del catálogo. Los archivos originales se conservan en origen.',
                'The CSV contains the catalogue record. Original files remain at the source.',
                'Die CSV enthält den Katalogeintrag. Die Originaldateien bleiben an der Quelle.',
              )}
            </small>
            <RecordDownload source={detail} primary />
          </footer>
        </Modal>
      )}
      {dialog && (
        <EvidenceDialog
          {...props}
          dialog={dialog}
          close={() => edit(undefined)}
          saved={(d, v) => {
            edit(undefined)
            if (d.mode === 'review') change(v.umfVersion)
            if (d.mode === 'source') {
              selectCut(timeKey(v.nominal, v.unit))
              search('')
              showAll(true)
            }
          }}
        />
      )}
    </div>
  )
}
