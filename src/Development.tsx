import { useEffect, useState } from 'react'
import { CalendarDays, Check } from 'lucide-react'
import type { Study } from '../shared'
import { Modal, type Lab } from './components'
import { t, dayLabel, inProgress, request, errorMessage } from './data'
import { localDay } from './studyTree'

export function useToday() {
  const [today, setToday] = useState(() => localDay())
  useEffect(() => {
    let handle: number
    function check() {
      const d = new Date()
      setToday(localDay(d))
      clearTimeout(handle)
      handle = window.setTimeout(
        check,
        new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - d.getTime() + 50,
      )
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(handle)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return today
}

export function DevelopmentControl({
  lab,
  study,
  reload,
}: {
  lab: Lab
  study: Study
  reload: () => Promise<void>
}) {
  const row = lab.data.development?.find((x) => x.studyId === study.id)
  const [editing, setEditing] = useState(false)
  const [start, setStart] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const close = () => {
    if (!busy) setEditing(false)
  }
  const open = () => {
    setRevision(row?.revision ?? 0)
    setStart(row?.startedOn ?? lab.today)
    setError('')
    setEditing(true)
  }
  const save = async (startedOn: string | null) => {
    setBusy(true)
    setError('')
    try {
      await request('development', 'PUT', { studyId: study.id, startedOn, revision })
    } catch (e) {
      setError(errorMessage((e as Error).message))
      setBusy(false)
      return
    }
    setEditing(false)
    setBusy(false)
    try {
      await reload()
      lab.notify(t('Seguimiento actualizado', 'Tracking updated', 'Status aktualisiert'))
    } catch {
      lab.notify(
        t(
          'Cambio guardado. Actualizá la vista.',
          'Saved. Refresh the page.',
          'Gespeichert. Bitte Ansicht aktualisieren.',
        ),
      )
    }
  }
  return (
    <>
      <button className="link dev-change" onClick={open}>
        <CalendarDays size={16} />
        {row?.startedOn
          ? t(
              'Desde el ' + dayLabel(row.startedOn) + ' · Editar',
              'Since ' + dayLabel(row.startedOn) + ' · Edit',
              'Seit ' + dayLabel(row.startedOn) + ' · Bearbeiten',
            )
          : t('Iniciar desarrollo', 'Start work', 'Arbeit beginnen')}
      </button>
      {editing && (
        <Modal title={t('Seguimiento de la idea', 'Track this idea', 'Bearbeitungsstand')} close={close}>
          <div className="dev-editor">
            <b>{lab.label('title', study.title)}</b>
            <label>
              {t('Inicio del desarrollo', 'Start date', 'Arbeitsbeginn')}
              <input
                type="date"
                data-start
                value={start}
                max={lab.today}
                min="0001-01-01"
                disabled={busy}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <p>
              {t(
                'Los días se cuentan desde esta fecha, aunque la idea haya entrado al Lab más tarde. El foco, el orden y las aprobaciones se mantienen.',
                'Days are counted from this date, even if the idea was added later. Focus, priorities and approvals stay the same.',
                'Die Tage zählen ab diesem Datum, auch wenn die Idee später eingetragen wurde. Schwerpunkt, Reihenfolge und Freigaben bleiben erhalten.',
              )}
            </p>
            {row?.startedOn && (
              <button className="link" disabled={busy} onClick={() => save(null)}>
                {t(
                  'Volver a En espera y quitar la fecha',
                  'Move to Waiting and clear the date',
                  'Zurück auf Wartend und Datum löschen',
                )}
              </button>
            )}
            {error && (
              <p className="plan-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <footer>
            <button className="secondary" disabled={busy} onClick={close}>
              {t('Cancelar', 'Cancel', 'Abbrechen')}
            </button>
            <button
              className="primary"
              disabled={busy || !start || start > lab.today || start === row?.startedOn}
              onClick={() => save(start)}
            >
              <Check size={16} />
              {row?.startedOn ? t('Guardar fecha', 'Save date', 'Datum speichern') : inProgress()}
            </button>
          </footer>
        </Modal>
      )}
    </>
  )
}
