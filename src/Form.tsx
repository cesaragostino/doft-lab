import { OutcomeField } from './StudyOutcome'
import { resultTemplate } from './resultTemplate'
import { useState, type FormEvent } from 'react'
import { Check, Eye, PencilLine, Upload, Save, Paperclip } from 'lucide-react'
import {
  trialOutcomes,
  trialLimits,
  type TrialOutcome,
  type Entry,
  kinds,
  statuses,
  verdicts,
  type Kind,
  type Study,
  type StudyOutcome,
  type Status,
  type Verdict,
} from '../shared'
import { Modal, Markdown, isImage, pending, type Panel, type Lab } from './components'
import {
  trialOrigin,
  trialScope,
  trialLabel,
  errorMessage,
  fileUrl,
  kindName,
  request,
  statusName,
  t,
  verdictName,
} from './data'

export function Editor({
  lab,
  panel,
  close,
  reload,
  newIdea = false,
}: {
  lab: Lab
  panel: Panel
  close: () => void
  reload: () => Promise<void>
  newIdea?: boolean
}) {
  const editor = panel.mode
  const st = 'study' in panel ? panel.study : undefined
  const edit = editor === 'study' ? st : undefined
  const [studyId, setId] = useState(st?.id ?? lab.studies[0]?.id ?? '')
  const [title, setTitle] = useState(edit?.title ?? '')
  const [body, setBody] = useState(edit?.question ?? '')
  const [topic, setTopic] = useState(edit?.topic ?? '')
  const [status, setStatus] = useState<Status>(edit?.status ?? 'idea')
  const [studyOutcome, setStudyOutcome] = useState<StudyOutcome | null>(edit?.studyOutcome ?? null)
  const [joint, setJoint] = useState(edit ? !!edit.joint : lab.data.collaboration)
  const selected = lab.studies.find((s) => s.id === studyId)
  const trial = panel.mode === 'entry' && panel.trial
  const [outcome, setOutcome] = useState<TrialOutcome | ''>('')
  const [trialSummary, setSummary] = useState('')
  const [trialLimit, setLimit] = useState('')
  const [trialSource, setSource] = useState('')
  const [kind, setKind] = useState<Kind>(
    trial ? 'experiment' : panel.mode === 'entry' && panel.finding ? 'finding' : 'note',
  )
  const structured = kind === 'experiment' && !!(trial || outcome)
  const incomplete = structured && (!outcome || !trialSummary.trim() || !trialLimit.trim())
  const blocked =
    editor === 'entry' &&
    selected &&
    pending(lab, selected) &&
    (kind === 'experiment' || kind === 'finding')
  const [verdict, setVerdict] = useState<Verdict>('observation')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [discard, setDiscard] = useState(false)
  const heading = newIdea
    ? t('Nueva idea', 'New idea', 'Neue Idee')
    : editor === 'study'
      ? edit
        ? t('Editar estudio', 'Edit study', 'Studie bearbeiten')
        : t('Nuevo estudio', 'New study', 'Neue Studie')
      : editor === 'upload'
        ? t('Adjuntar archivo', 'Attach file', 'Datei anhängen')
        : editor === 'approve'
          ? t('Aprobar versión', 'Approve revision', 'Version freigeben')
          : trial
            ? t('Nueva prueba', 'New test', 'Neuer Test')
            : kind === 'finding'
              ? t('Nuevo hallazgo', 'New finding', 'Neuer Befund')
              : t('Nueva entrada', 'New entry', 'Neuer Eintrag')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || blocked || incomplete) return
    setBusy(true)
    setError('')
    let path = ''
    try {
      if (editor === 'study') {
        const updated = await request<Study>(
          edit ? 'studies/' + edit.id : 'studies',
          edit ? 'PUT' : 'POST',
          {
            title,
            question: body,
            topic,
            status: newIdea ? 'idea' : status,
            studyOutcome: !newIdea && status === 'closed' ? studyOutcome : null,
            joint,
            revision: edit?.revision,
          },
        )
        path = '/study/' + updated.id
      } else if (editor === 'entry') {
        const saved = await request<Entry>('entries', 'POST', {
          studyId,
          revision: selected?.revision,
          title,
          body,
          kind,
          ...(structured ? { trialOutcome: outcome, trialSummary, trialLimit, trialSource } : {}),
          verdict: kind === 'finding' ? verdict : null,
        })
        if (structured) path = '/study/' + studyId + '/trials/' + saved.id
        else if (st) path = '/study/' + studyId + (kind === 'finding' ? '/findings' : '/journal')
        else path = kind === 'finding' ? '/findings' : '/journal'
      } else if (editor === 'upload') {
        if (!file) throw new Error('Elegí un archivo.')
        if (file.size > 20 * 1024 * 1024) throw new Error('El máximo es 20 MiB.')
        const form = new FormData()
        form.set('studyId', studyId)
        form.set('file', file)
        await request('files', 'POST', form)
        path = st ? '/study/' + studyId + '/files' : '/files'
      } else if (editor === 'approve' && st) {
        await request('studies/' + st.id + '/approvals', 'POST', { revision: st.revision })
      }
    } catch (err) {
      setError(String((err as Error).message))
      setBusy(false)
      return
    }
    close()
    if (path) lab.go(path)
    try {
      await reload()
      lab.notify(t('Guardado', 'Saved', 'Gespeichert'))
    } catch {
      lab.notify(
        t(
          'Guardado. Recargá la página para ver los cambios.',
          'Saved. Refresh the page to see the changes.',
          'Gespeichert. Lade die Seite neu, um die Änderungen zu sehen.',
        ),
      )
    }
  }
  const cancel = () => {
    if (busy) return
    if (
      !discard &&
      (title !== (edit?.title ?? '') ||
        body !== (edit?.question ?? '') ||
        file ||
        outcome ||
        trialSummary ||
        trialLimit ||
        trialSource ||
        topic !== (edit?.topic ?? '') ||
        (status === 'closed' && studyOutcome !== (edit?.studyOutcome ?? null)) ||
        status !== (edit?.status ?? 'idea'))
    )
      setDiscard(true)
    else close()
  }
  const attachable = lab.data.files.filter((f) => f.studyId === studyId)
  const canWrite = editor === 'entry' || editor === 'study'
  return (
    <Modal title={heading} close={cancel} wide={canWrite} withLanguage>
      <form onSubmit={submit}>
        <div className="pad fields">
          {(editor === 'entry' || editor === 'upload') && (
            <label>
              {t('Estudio', 'Study', 'Studie')}
              <select required value={studyId} onChange={(e) => setId(e.target.value)}>
                {lab.studies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {lab.label('title', s.title)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {canWrite && (
            <>
              <label>
                {trial
                  ? t('Pregunta de la prueba', 'Test question', 'Fragestellung des Tests')
                  : t('Título', 'Title', 'Titel')}
                <input
                  data-start
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={160}
                  placeholder={
                    newIdea
                      ? t('Nombre de la idea', 'Idea title', 'Titel der Idee')
                      : editor === 'study'
                        ? t('Nombre del estudio', 'Study name', 'Name der Studie')
                        : trial
                          ? t('¿Qué se puso a prueba?', 'What was tested?', 'Was wurde geprüft?')
                          : t('Título de la entrada', 'Entry title', 'Titel des Eintrags')
                  }
                />
              </label>
              <div className="inline fieldsrow">
                {editor === 'study' ? (
                  <>
                    <label>
                      {newIdea
                        ? t('Origen o tema', 'Origin or topic', 'Herkunft oder Thema')
                        : t('Tema', 'Topic', 'Thema')}
                      <input
                        list="topics"
                        maxLength={80}
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder={t('Opcional', 'Optional', 'Optional')}
                      />
                    </label>
                    <datalist id="topics">
                      {Array.from(new Set(lab.studies.map((s) => s.topic).filter(Boolean))).map(
                        (topic) => (
                          <option value={topic} key={topic} />
                        ),
                      )}
                    </datalist>
                    <label>
                      {t('Estado', 'Status', 'Status')}
                      <select
                        name="status"
                        disabled={newIdea}
                        value={status}
                        onChange={(e) => setStatus(e.target.value as Status)}
                      >
                        {statuses.map((k) => (
                          <option key={k} value={k}>
                            {statusName[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      {t('Tipo de entrada', 'Entry type', 'Art des Eintrags')}
                      <select
                        disabled={!!trial}
                        value={kind}
                        onChange={(e) => setKind(e.target.value as Kind)}
                      >
                        {kinds.map((k) => (
                          <option key={k} value={k}>
                            {kindName[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {kind === 'experiment' && (
                      <label>
                        {t('Resultado de la prueba', 'Test outcome', 'Testergebnis')}
                        <select
                          name="trialOutcome"
                          required={!!trial}
                          value={outcome}
                          onChange={(e) => setOutcome(e.target.value as TrialOutcome | '')}
                        >
                          <option value="">
                            {trial
                              ? t('Elegir resultado', 'Choose outcome', 'Ergebnis wählen')
                              : t('Sin clasificar', 'Unclassified', 'Nicht eingestuft')}
                          </option>
                          {trialOutcomes.map((o) => (
                            <option key={o} value={o}>
                              {trialLabel(o)}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {kind === 'finding' && (
                      <label>
                        {t('Resultado', 'Outcome', 'Ergebnis')}
                        <select value={verdict} onChange={(e) => setVerdict(e.target.value as Verdict)}>
                          {verdicts.map((k) => (
                            <option key={k} value={k}>
                              {verdictName[k]}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </>
                )}
              </div>
              {editor === 'study' && !newIdea && status === 'closed' && (
                <OutcomeField value={studyOutcome} onChange={setStudyOutcome} />
              )}
              {structured && (
                <>
                  <label>
                    {t('Resultado en una frase', 'Result in one sentence', 'Ergebnis in einem Satz')}
                    <textarea
                      name="trialSummary"
                      className="trial-field"
                      rows={2}
                      maxLength={trialLimits.trialSummary}
                      required
                      value={trialSummary}
                      onChange={(e) => setSummary(e.target.value)}
                    />
                  </label>
                  <label>
                    {trialScope()}
                    <textarea
                      name="trialLimit"
                      className="trial-field"
                      rows={2}
                      maxLength={trialLimits.trialLimit}
                      required
                      value={trialLimit}
                      onChange={(e) => setLimit(e.target.value)}
                      placeholder={t(
                        '¿Qué permite concluir esta medición y qué queda abierto?',
                        'What does the measurement establish and what is still open?',
                        'Was zeigt die Messung und was bleibt offen?',
                      )}
                    />
                  </label>
                  <label>
                    {trialOrigin()}
                    <input
                      name="trialSource"
                      maxLength={trialLimits.trialSource}
                      value={trialSource}
                      onChange={(e) => setSource(e.target.value)}
                      placeholder={t(
                        'Sección, versión o archivo (opcional)',
                        'Section, revision or file (optional)',
                        'Abschnitt, Version oder Datei (optional)',
                      )}
                    />
                  </label>
                </>
              )}
              {editor === 'study' && !edit && lab.data.collaboration && (
                <label>
                  {t('Acuerdo del estudio', 'Study agreement', 'Freigaberegelung')}
                  <select
                    value={joint ? 'joint' : 'solo'}
                    onChange={(e) => setJoint(e.target.value === 'joint')}
                  >
                    <option value="joint">
                      {t(
                        'Conjunto · dos aprobaciones por versión',
                        'Joint · two approvals per revision',
                        'Gemeinsam · zwei Freigaben pro Version',
                      )}
                    </option>
                    <option value="solo">
                      {t(
                        'Individual · sin aprobación previa',
                        'Solo · no prior approval',
                        'Einzeln · ohne vorherige Freigabe',
                      )}
                    </option>
                  </select>
                  <small>
                    {t(
                      'Todos los miembros pueden leer y editar el estudio. El acuerdo queda fijo al crearlo.',
                      'All members can read and edit the study. The agreement is fixed at creation.',
                      'Alle Mitglieder können die Studie lesen und bearbeiten. Die Freigaberegelung lässt sich später nicht mehr ändern.',
                    )}
                  </small>
                </label>
              )}
              {blocked && (
                <p role="alert">
                  {t(
                    'El estudio requiere dos aprobaciones para registrar experimentos y hallazgos. Podés guardar una nota o hipótesis.',
                    'This revision needs two approvals for experiments and findings. You can add a note or hypothesis.',
                    'Für Experimente und Befunde braucht diese Version zwei Freigaben. Du kannst eine Notiz oder Hypothese hinzufügen.',
                  )}
                </p>
              )}
              <div>
                <div className="inline toolbar">
                  <label htmlFor="body">
                    {editor === 'study'
                      ? t(
                          'Pregunta e intuición original',
                          'Question and original idea',
                          'Fragestellung und ursprüngliche Idee',
                        )
                      : structured
                        ? t(
                            'Método, datos y lectura',
                            'Method, data and interpretation',
                            'Methode, Daten und Auswertung',
                          )
                        : t('Contenido', 'Text', 'Text')}
                  </label>
                  <button className="link" type="button" onClick={() => setPreview(!preview)}>
                    {preview ? <PencilLine /> : <Eye />}
                    {preview
                      ? t('Editar', 'Edit', 'Bearbeiten')
                      : t('Vista previa', 'Preview', 'Vorschau')}
                  </button>
                </div>
                {!preview &&
                  editor === 'entry' &&
                  (kind === 'finding' || kind === 'experiment') &&
                  !body.trim() && (
                    <button
                      type="button"
                      className="link"
                      style={{ marginBottom: 10 }}
                      onClick={() => setBody(resultTemplate())}
                    >
                      {t(
                        'Usar tabla de premisas y resultados',
                        'Use a premises and results table',
                        'Tabelle für Voraussetzungen und Ergebnisse einfügen',
                      )}
                    </button>
                  )}
                {preview ? (
                  <div className="preview">
                    <Markdown value={body} />
                  </div>
                ) : (
                  <textarea
                    id="body"
                    value={body}
                    maxLength={editor === 'study' ? 12000 : 50000}
                    rows={7}
                    required
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={
                      editor === 'study'
                        ? t(
                            '¿Qué querés averiguar?',
                            'What do you want to investigate?',
                            'Was möchtest du untersuchen?',
                          )
                        : t(
                            'Escribí tu observación, método o resultado…',
                            'Record your observation, method or result…',
                            'Beschreibe deine Beobachtung, Methode oder dein Ergebnis…',
                          )
                    }
                  />
                )}
                <small>
                  {t(
                    'Admite Markdown, tablas y ecuaciones con $…$.',
                    'Supports Markdown, tables and equations with $…$.',
                    'Unterstützt Markdown, Tabellen und Formeln mit $…$.',
                  )}
                </small>
              </div>
              {!!attachable.length && (
                <div className="inline addref">
                  <Paperclip size={17} />
                  <select
                    aria-label={t('Insertar archivo', 'Insert file', 'Datei einfügen')}
                    value=""
                    onChange={(e) => {
                      const f = attachable.find((f) => f.id === e.target.value)
                      if (f)
                        setBody(
                          (b) =>
                            b +
                            '\n\n' +
                            (isImage(f.name) ? '!' : '') +
                            '[' +
                            f.name.replace(/[\[\]]/g, '') +
                            '](' +
                            fileUrl(f.id) +
                            ')',
                        )
                    }}
                  >
                    <option value="" disabled>
                      {t(
                        'Citar un archivo del estudio',
                        'Insert a study file',
                        'Datei aus der Studie einfügen',
                      )}
                    </option>
                    {attachable.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {edit && (
                <small>
                  {edit.joint
                    ? t(
                        'Se guardará una versión nueva, pendiente de aprobación.',
                        'This creates a new revision without prior approvals.',
                        'Es entsteht eine neue Version. Bisherige Freigaben werden nicht übernommen.',
                      )
                    : t(
                        'Se guardará una versión nueva. La anterior seguirá disponible en el historial.',
                        'A new revision will be saved. The previous one stays in the history.',
                        'Es wird eine neue Version gespeichert. Die vorherige bleibt im Versionsverlauf erhalten.',
                      )}
                </small>
              )}
              {editor === 'entry' && (
                <small>
                  {t(
                    'La bitácora conserva el original. Las correcciones se registran en otra entrada.',
                    'The journal preserves originals. Add a new entry for corrections.',
                    'Das Laborbuch bewahrt den ursprünglichen Eintrag auf. Lege für Korrekturen einen neuen Eintrag an.',
                  )}
                </small>
              )}
            </>
          )}
          {editor === 'upload' && (
            <>
              <label>
                {t('Archivo', 'File', 'Datei')}
                <input
                  required
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.csv,.txt,.md,.json,.zip,.npz"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <small>PNG, JPEG, WebP, PDF, CSV, TXT, Markdown, JSON, ZIP, NPZ · 20 MiB</small>
              <p>
                {lab.data.local
                  ? t(
                      'El archivo se guardará en este espacio local.',
                      'Your file will be saved locally.',
                      'Die Datei wird lokal gespeichert.',
                    )
                  : t(
                      'Todos los participantes del laboratorio podrán descargar este archivo.',
                      'All members of this lab can download this file.',
                      'Alle Mitglieder des Labors können diese Datei herunterladen.',
                    )}
              </p>
            </>
          )}
          {editor === 'approve' && st && (
            <>
              <h3>
                {lab.label('title', st.title)} · v{st.revision}
              </h3>
              <Markdown value={st.question} />
              <p>
                {t(
                  'Tu aprobación queda asociada únicamente a esta versión del estudio.',
                  'Your approval applies only to this study revision.',
                  'Deine Freigabe gilt nur für diese Version der Studie.',
                )}
              </p>
            </>
          )}
          {error && <div role="alert">{errorMessage(error)}</div>}
        </div>
        <footer>
          {discard ? (
            <>
              <button className="secondary" type="button" onClick={() => setDiscard(false)}>
                {t('Seguir editando', 'Keep editing', 'Weiter bearbeiten')}
              </button>
              <button className="danger" type="button" onClick={close}>
                {t('Descartar cambios', 'Discard changes', 'Änderungen verwerfen')}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="secondary" onClick={cancel} disabled={busy}>
                {t('Cancelar', 'Cancel', 'Abbrechen')}
              </button>
              <button
                className="primary"
                disabled={busy || blocked || incomplete || (canWrite && (!body.trim() || !title.trim()))}
                type="submit"
              >
                {editor === 'upload' ? <Upload /> : editor === 'approve' ? <Check /> : <Save />}
                {busy
                  ? t('Guardando…', 'Saving…', 'Wird gespeichert…')
                  : editor === 'approve'
                    ? t('Aprobar', 'Approve', 'Freigeben')
                    : editor === 'upload'
                      ? t('Adjuntar', 'Attach', 'Anhängen')
                      : t('Guardar', 'Save', 'Speichern')}
              </button>
            </>
          )}
        </footer>
      </form>
    </Modal>
  )
}
