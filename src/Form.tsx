import { useState, type FormEvent } from 'react'
import { Check, Eye, PencilLine, Upload, Save, Paperclip } from 'lucide-react'
import { kinds, statuses, verdicts, type Kind, type Study, type Status, type Verdict } from '../shared'
import { Modal, Markdown, isImage, pending, type Panel, type Lab } from './components'
import { fileUrl, kindName, request, statusName, t, verdictName } from './data'

export function Editor({
  lab,
  panel,
  close,
  reload,
}: {
  lab: Lab
  panel: Panel
  close: () => void
  reload: () => Promise<void>
}) {
  const editor = panel.mode
  const st = 'study' in panel ? panel.study : undefined
  const edit = editor === 'study' ? st : undefined
  const [studyId, setId] = useState(st?.id ?? lab.studies[0]?.id ?? '')
  const [title, setTitle] = useState(edit?.title ?? '')
  const [body, setBody] = useState(edit?.question ?? '')
  const [topic, setTopic] = useState(edit?.topic ?? '')
  const [status, setStatus] = useState<Status>(edit?.status ?? 'idea')
  const [joint, setJoint] = useState(edit ? !!edit.joint : lab.data.collaboration)
  const selected = lab.studies.find((s) => s.id === studyId)
  const [kind, setKind] = useState<Kind>(panel.mode === 'entry' && panel.finding ? 'finding' : 'note')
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
  const heading =
    editor === 'study'
      ? edit
        ? t('Editar estudio', 'Edit study')
        : t('Nuevo estudio', 'New study')
      : editor === 'upload'
        ? t('Adjuntar archivo', 'Attach file')
        : editor === 'approve'
          ? t('Aprobar versión', 'Approve revision')
          : kind === 'finding'
            ? t('Nuevo hallazgo', 'New finding')
            : t('Nueva entrada', 'New entry')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || blocked) return
    setBusy(true)
    setError('')
    let path = ''
    try {
      if (editor === 'study') {
        const updated = await request<Study>(
          edit ? 'studies/' + edit.id : 'studies',
          edit ? 'PUT' : 'POST',
          { title, question: body, topic, status, joint, revision: edit?.revision },
        )
        path = '/study/' + updated.id
      } else if (editor === 'entry') {
        await request('entries', 'POST', {
          studyId,
          revision: selected?.revision,
          title,
          body,
          kind,
          verdict: kind === 'finding' ? verdict : null,
        })
        if (st) path = '/study/' + studyId + (kind === 'finding' ? '/findings' : '/journal')
        else path = kind === 'finding' ? '/findings' : '/journal'
      } else if (editor === 'upload') {
        if (!file) throw new Error(t('Elegí un archivo.', 'Choose a file.'))
        if (file.size > 20 * 1024 * 1024)
          throw new Error(t('El máximo es 20 MiB.', 'Maximum size is 20 MiB.'))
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
      lab.notify(t('Guardado', 'Saved'))
    } catch {
      lab.notify(
        t(
          'Guardado. Recargá la página para ver los cambios.',
          'Saved. Refresh the page to see the changes.',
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
        topic !== (edit?.topic ?? '') ||
        status !== (edit?.status ?? 'idea'))
    )
      setDiscard(true)
    else close()
  }
  const attachable = lab.data.files.filter((f) => f.studyId === studyId)
  const canWrite = editor === 'entry' || editor === 'study'
  return (
    <Modal title={heading} close={cancel} wide={canWrite}>
      <form onSubmit={submit}>
        <div className="pad fields">
          {(editor === 'entry' || editor === 'upload') && (
            <label>
              {t('Estudio', 'Study')}
              <select required value={studyId} onChange={(e) => setId(e.target.value)}>
                {lab.studies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {canWrite && (
            <>
              <label>
                {t('Título', 'Title')}
                <input
                  data-start
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={160}
                  placeholder={
                    editor === 'study'
                      ? t('Nombre del estudio', 'Study name')
                      : t('Título de la entrada', 'Entry title')
                  }
                />
              </label>
              <div className="inline fieldsrow">
                {editor === 'study' ? (
                  <>
                    <label>
                      {t('Tema', 'Topic')}
                      <input
                        list="topics"
                        maxLength={80}
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder={t('Opcional', 'Optional')}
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
                      {t('Estado', 'Status')}
                      <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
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
                      {t('Tipo de entrada', 'Entry type')}
                      <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                        {kinds.map((k) => (
                          <option key={k} value={k}>
                            {kindName[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {kind === 'finding' && (
                      <label>
                        {t('Resultado', 'Outcome')}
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
              {editor === 'study' && !edit && lab.data.collaboration && (
                <label>
                  {t('Acuerdo del estudio', 'Study agreement')}
                  <select
                    value={joint ? 'joint' : 'solo'}
                    onChange={(e) => setJoint(e.target.value === 'joint')}
                  >
                    <option value="joint">
                      {t(
                        'Conjunto · dos aprobaciones por versión',
                        'Joint · two approvals per revision',
                      )}
                    </option>
                    <option value="solo">
                      {t('Individual · sin aprobación previa', 'Solo · no prior approval')}
                    </option>
                  </select>
                  <small>
                    {t(
                      'Todos los miembros pueden leer y editar el estudio. El acuerdo queda fijo al crearlo.',
                      'All members can read and edit the study. The agreement is fixed at creation.',
                    )}
                  </small>
                </label>
              )}
              {blocked && (
                <p role="alert">
                  {t(
                    'El estudio requiere dos aprobaciones para registrar experimentos y hallazgos. Podés guardar una nota o hipótesis.',
                    'This revision needs two approvals for experiments and findings. You can add a note or hypothesis.',
                  )}
                </p>
              )}
              <div>
                <div className="inline toolbar">
                  <label htmlFor="body">
                    {editor === 'study'
                      ? t('Pregunta e intuición original', 'Question and original idea')
                      : t('Contenido', 'Text')}
                  </label>
                  <button className="link" type="button" onClick={() => setPreview(!preview)}>
                    {preview ? <PencilLine /> : <Eye />}
                    {preview ? t('Editar', 'Edit') : t('Vista previa', 'Preview')}
                  </button>
                </div>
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
                        ? t('¿Qué querés averiguar?', 'What do you want to investigate?')
                        : t(
                            'Escribí tu observación, método o resultado…',
                            'Record your observation, method or result…',
                          )
                    }
                  />
                )}
                <small>
                  {t(
                    'Admite Markdown, tablas y ecuaciones con $…$.',
                    'Supports Markdown, tables and equations with $…$.',
                  )}
                </small>
              </div>
              {!!attachable.length && (
                <div className="inline addref">
                  <Paperclip size={17} />
                  <select
                    aria-label={t('Insertar archivo', 'Insert file')}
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
                      {t('Citar un archivo del estudio', 'Insert a study file')}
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
                  {t(
                    'Se guardará una versión nueva, pendiente de aprobación.',
                    'This creates a new revision without prior approvals.',
                  )}
                </small>
              )}
              {editor === 'entry' && (
                <small>
                  {t(
                    'La bitácora conserva el original. Las correcciones se registran en otra entrada.',
                    'The journal preserves originals. Add a new entry for corrections.',
                  )}
                </small>
              )}
            </>
          )}
          {editor === 'upload' && (
            <>
              <label>
                {t('Archivo', 'File')}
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
                    )
                  : t(
                      'Todos los participantes del laboratorio podrán descargar este archivo.',
                      'All members of this lab can download this file.',
                    )}
              </p>
            </>
          )}
          {editor === 'approve' && st && (
            <>
              <h3>
                {st.title} · v{st.revision}
              </h3>
              <Markdown value={st.question} />
              <p>
                {t(
                  'Tu aprobación queda asociada únicamente a esta versión del estudio.',
                  'Your approval applies only to this study revision.',
                )}
              </p>
            </>
          )}
          {error && <div role="alert">{error}</div>}
        </div>
        <footer>
          {discard ? (
            <>
              <button className="secondary" type="button" onClick={() => setDiscard(false)}>
                {t('Seguir editando', 'Keep editing')}
              </button>
              <button className="danger" type="button" onClick={close}>
                {t('Descartar cambios', 'Discard changes')}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="secondary" onClick={cancel} disabled={busy}>
                {t('Cancelar', 'Cancel')}
              </button>
              <button
                className="primary"
                disabled={busy || blocked || (canWrite && (!body.trim() || !title.trim()))}
                type="submit"
              >
                {editor === 'upload' ? <Upload /> : editor === 'approve' ? <Check /> : <Save />}
                {busy
                  ? t('Guardando…', 'Saving…')
                  : editor === 'approve'
                    ? t('Aprobar', 'Approve')
                    : editor === 'upload'
                      ? t('Adjuntar', 'Attach')
                      : t('Guardar', 'Save')}
              </button>
            </>
          )}
        </footer>
      </form>
    </Modal>
  )
}
