import { Stations } from './Stations'
import { useState } from 'react'
import { ArrowUp, ArrowDown, Plus, Minus, Target, ArrowRight, ListOrdered, Pencil } from 'lucide-react'
import type { AgendaItem, Study } from '../shared'
import { Modal, type Lab } from './components'
import { errorMessage, localizedMarkdown, languages, type Language, request, t } from './data'
import { moveIdea, type Move } from './priorityOrder'

export const focusName = () => t('Foco actual', 'Current focus', 'Aktueller Schwerpunkt')
export const orderName = () => t('Ordenar prioridades', 'Set priorities', 'Prioritäten ordnen')
export const unranked = () => t('Sin priorizar', 'Unranked', 'Noch ohne Priorität')
export function FocusCard({ lab, items }: { lab: Lab; items: AgendaItem[] }) {
  const first = items[0]
  const study = first?.focus && lab.studies.find((s) => s.id === first.studyId)
  if (!study) return null
  return (
    <section className="box current-focus">
      <div className="inline">
        <Target size={17} />
        {focusName()}
      </div>
      <a className="focus-title" href={'#/study/' + study.id}>
        <Stations lab={lab} record={study} />
        {lab.label('title', study.title)}
      </a>
      {first.reason && <p>{localizedMarkdown(first.reason)}</p>}
      <a href="#/pending" className="link">
        {t('Ver prioridades', 'View priorities', 'Prioritäten ansehen')}
        <ArrowRight size={15} />
      </a>
    </section>
  )
}

export function PlanEditor({
  lab,
  initial,
  choices,
  reload,
  close,
}: {
  lab: Lab
  initial: AgendaItem[]
  choices: Study[]
  reload: () => Promise<void>
  close: () => void
}) {
  // Keep the original revision with the draft, including across refreshes and language changes.
  const [revision] = useState(lab.data.agenda?.[0]?.revision ?? 0)
  const [items, setItems] = useState(initial)
  const [editing, edit] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [announcement, announce] = useState('')
  const byId = new Map(choices.map((s) => [s.id, s]))
  const selected = new Set(items.map((item) => item.studyId))
  const remaining = choices.filter((s) => !selected.has(s.id))
  const title = (id: string) => lab.label('title', byId.get(id)?.title ?? id)
  const move = (id: string, action: Move) => {
    const next = moveIdea(items, id, action)
    const pos = next.findIndex((v) => v.studyId === id)
    setItems(next)
    if (action === 'remove' && editing === id) edit('')
    announce(
      [title(id), pos < 0 ? unranked() : String(pos + 1), next[pos]?.focus ? focusName() : '']
        .filter(Boolean)
        .join(' · '),
    )
  }
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await request('agenda', 'PUT', {
        revision,
        items: items.map((i) => ({ ...i, reason: i.reason.trim() })),
      })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
      return
    }
    close()
    try {
      await reload()
      lab.notify(t('Prioridades guardadas', 'Priorities saved', 'Prioritäten gespeichert'))
    } catch {
      lab.notify(
        t(
          'Orden guardado. Actualizá la vista.',
          'Order saved. Refresh the page.',
          'Gespeichert. Bitte Ansicht aktualisieren.',
        ),
      )
    }
  }
  const focusButton = (id: string, active: boolean) => {
    const name = active
      ? t('Quitar foco', 'Clear focus', 'Schwerpunkt entfernen')
      : t('Marcar como foco', 'Set as focus', 'Als Schwerpunkt wählen')
    return (
      <button
        aria-pressed={active}
        className="set-focus"
        title={name}
        aria-label={name + ' · ' + title(id)}
        onClick={() => move(id, 'focus')}
      >
        <Target size={15} />
        {active ? focusName() : t('Foco', 'Focus', 'Fokus')}
      </button>
    )
  }
  return (
    <Modal
      wide
      title={orderName()}
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="plan-editor">
        <p>
          {t(
            'Agregá ideas en el orden en que conviene abordarlas. Podés marcar una como foco para fijarla arriba y mostrarla en la portada. El orden se comparte con el equipo y se guarda aparte de las aprobaciones.',
            'Add ideas in the order you want to tackle them. Choose one focus to pin it first and show it on the overview. The team shares this order. Approvals stay separate.',
            'Füge Ideen in der gewünschten Reihenfolge hinzu. Ein Schwerpunkt steht an erster Stelle und erscheint in der Übersicht. Die Reihenfolge gilt für das Team. Freigaben bleiben davon unabhängig.',
          )}
        </p>
        <span role="status" className="priority-live">
          {announcement}
        </span>
        <fieldset disabled={busy}>
          {items.map(({ studyId: id, focus, reason }, i) => {
            const up = t('Subir', 'Move up', 'Nach oben')
            const down = t('Bajar', 'Move down', 'Nach unten')
            const remove = t('Quitar prioridad', 'Remove priority', 'Priorität entfernen')
            const why = t('Motivo', 'Reason', 'Begründung')
            return (
              <div className="plan-item" key={id}>
                <div className="plan-line">
                  <span className="priority-n">{i + 1}</span>
                  <b>
                    <Stations lab={lab} record={byId.get(id)} />
                    {title(id)}
                  </b>
                  <div className="plan-controls">
                    {focusButton(id, focus)}
                    <button
                      className="icon"
                      disabled={i === 0 || items[i - 1].focus}
                      aria-label={up + ' · ' + title(id)}
                      title={up}
                      onClick={() => move(id, 'up')}
                    >
                      <ArrowUp size={17} />
                    </button>
                    <button
                      className="icon"
                      disabled={focus || i === items.length - 1}
                      aria-label={down + ' · ' + title(id)}
                      title={down}
                      onClick={() => move(id, 'down')}
                    >
                      <ArrowDown size={17} />
                    </button>
                    <button
                      className="icon"
                      aria-label={remove + ' · ' + title(id)}
                      title={remove}
                      onClick={() => move(id, 'remove')}
                    >
                      <Minus size={17} />
                    </button>
                  </div>
                </div>
                <button
                  className="plan-why"
                  aria-expanded={editing === id}
                  aria-label={why + ' · ' + title(id)}
                  onClick={() => edit(editing === id ? '' : id)}
                >
                  <Pencil size={13} />
                  {editing === id
                    ? why
                    : localizedMarkdown(reason) ||
                      t('Agregar motivo', 'Add reason', 'Begründung hinzufügen')}
                </button>
                {editing === id && (
                  <div className="reason-fields">
                    <ReasonFields
                      value={reason}
                      label={why + ' · ' + title(id)}
                      update={(value) =>
                        setItems(items.map((x) => (x.studyId === id ? { ...x, reason: value } : x)))
                      }
                    />
                  </div>
                )}
              </div>
            )
          })}
          {!!remaining.length && (
            <h3>
              {unranked()} · {remaining.length}
            </h3>
          )}
          {remaining.map((s) => (
            <div key={s.id} className="plan-item plan-line">
              <b>
                <Stations lab={lab} record={s} />
                {title(s.id)}
              </b>
              <div className="plan-controls">
                {focusButton(s.id, false)}
                <button
                  className="link"
                  aria-label={t('Priorizar', 'Prioritize', 'Priorisieren') + ' · ' + title(s.id)}
                  onClick={() => move(s.id, 'add')}
                >
                  <Plus size={15} />
                  {t('Priorizar', 'Prioritize', 'Priorisieren')}
                </button>
              </div>
            </div>
          ))}
        </fieldset>
      </div>
      <footer>
        {error && (
          <div className="plan-error" role="alert">
            {errorMessage(error)}
          </div>
        )}
        <button className="secondary" disabled={busy} onClick={close}>
          {t('Cancelar', 'Cancel', 'Abbrechen')}
        </button>
        <button
          className="primary"
          disabled={busy || JSON.stringify(initial) === JSON.stringify(items)}
          onClick={save}
        >
          <ListOrdered size={17} />
          {t('Guardar orden', 'Save order', 'Speichern')}
        </button>
      </footer>
    </Modal>
  )
}

// Parallel editions stay in the shared record so offline backups preserve all languages.
function ReasonFields({
  value,
  label,
  update,
}: {
  value: string
  label: string
  update: (next: string) => void
}) {
  const parts = value.split(/^<!-- lang:(es|en|de) -->\r?\n/gm)
  const parallel = parts.length >= 5 && parts[0] === ''
  if (!parallel)
    return (
      <>
        <textarea
          rows={3}
          aria-label={label}
          maxLength={1000}
          value={value}
          onChange={(e) => update(e.target.value)}
        />
        <small>
          {t(
            'Explicá qué pregunta resuelve o qué trabajo permite iniciar.',
            'Explain which question this answers or what work it enables.',
            'Welche Frage wird geklärt oder welche Arbeit wird dadurch möglich?',
          )}
        </small>
      </>
    )
  const fields = parts.filter((_, i) => i % 2 === 1) as Language[]
  return (
    <>
      {fields.map((code, i) => {
        const idx = 2 * i + 2
        const suffix = i === fields.length - 1 ? '' : '\n\n'
        const text = suffix && parts[idx].endsWith(suffix) ? parts[idx].slice(0, -2) : parts[idx]
        return (
          <label key={i}>
            {languages[code]}
            <textarea
              rows={2}
              lang={code}
              maxLength={1000 - value.length + text.length}
              aria-label={label + ' · ' + languages[code]}
              value={text}
              onChange={(e) =>
                update(
                  fields
                    .map(
                      (lang, j) =>
                        '<!-- lang:' +
                        lang +
                        ' -->\n' +
                        (i === j ? e.target.value + suffix : parts[2 * j + 2]),
                    )
                    .join(''),
                )
              }
            />
          </label>
        )
      })}
      <small>
        {t(
          'Si cambiás el motivo, revisá también las otras versiones.',
          'If you change the reason, review the other versions too.',
          'Wenn du die Begründung änderst, prüfe auch die anderen Fassungen.',
        )}
      </small>
    </>
  )
}
