import type { RecordLabels } from '../record-labels'
import type { ReactNode } from 'react'
import { CutDownload } from './SourceDownloads'
import { ChevronLeft, ChevronRight, Eye } from 'lucide-react'
import { clock, type Source } from '../evidence'
import { t } from './data'
import { evidenceLabels, formatNumber } from './evidenceLabels'

const untimed = 'untimed'

// Group equivalent decimal spellings without rounding or changing the original source.
// The clock accepts up to 15 integer digits and 12 decimal places.
export function timeKey(nominal: string, unit: string) {
  if (!nominal) return untimed
  const [whole, fraction = ''] = nominal.split('.')
  return whole.padStart(15, '0') + fraction.padEnd(12, '0') + ' ' + unit
}

type Props = {
  translate: RecordLabels['label']
  sources: Source[]
  inspect: (source: Source) => void
  selected?: string
  select: (cut?: string) => void
  children: (s: Source) => ReactNode
}

export function TimeComparison({ sources, selected, select, children, translate, inspect }: Props) {
  if (sources.filter((s) => s.nominal).length < 12) return <>{sources.map(children)}</>

  const l = evidenceLabels(t)
  const groups = new Map<string, Source[]>()
  for (const s of sources) {
    const key = timeKey(s.nominal, s.unit)
    const group = groups.get(key)
    if (group) group.push(s)
    else groups.set(key, [s])
  }
  const cuts = [...groups.keys()].filter((k) => k !== untimed).sort()
  const active = selected === '' || (selected && groups.has(selected)) ? selected : cuts.at(-1)!
  const index = cuts.indexOf(active)
  const visible = groups.get(active) ?? sources
  const unclocked = groups.get(untimed)?.length ?? 0
  const noClock = t('Sin reloj', 'Without clock', 'Ohne Zeitangabe')
  const number = (s: string) => formatNumber(s, t)
  const label = (key: string) => {
    const [s] = groups.get(key)!
    return number(s.nominal) + ' ' + s.unit
  }
  const columns = [
    l.name,
    l.actual,
    t('Desvío Δ', 'Time offset Δ', 'Abweichung Δ'),
    l.tick,
    l.step,
    l.spacing,
    l.unit,
  ]
  return (
    <>
      <section className="box ev-comparison">
        <div className="ev-cut">
          <label>
            {l.nominal}
            <select value={active} onChange={(e) => select(e.target.value)}>
              <option value="">
                {t('Todas', 'All', 'Alle')} ({sources.length})
              </option>
              {unclocked > 0 && (
                <option value={untimed}>
                  {noClock} ({unclocked})
                </option>
              )}
              {cuts.map((key) => (
                <option key={key} value={key}>
                  {label(key)}
                </option>
              ))}
            </select>
          </label>
          <div className="ev-move">
            <button className="secondary" disabled={index <= 0} onClick={() => select(cuts[index - 1])}>
              <ChevronLeft />
              {t('Anterior', 'Previous', 'Zurück')}
            </button>
            <button
              className="secondary"
              disabled={index < 0 || index === cuts.length - 1}
              onClick={() => select(cuts[index + 1])}
            >
              {t('Siguiente', 'Next', 'Weiter')}
              <ChevronRight />
            </button>
          </div>
          {unclocked > 0 && active !== untimed && (
            <button className="link" onClick={() => select(untimed)}>
              {noClock} ({unclocked})
            </button>
          )}
        </div>
        <div className="ev-row ev-count">
          <small role="status">
            {t('Fuentes visibles', 'Sources shown', 'Angezeigte Quellen')} · {visible.length} /{' '}
            {sources.length}
            {index >= 0 && (
              <>
                {' '}
                · {t('Corte', 'Time point', 'Zeitpunkt')} {index + 1} / {cuts.length}
              </>
            )}
          </small>
          {index >= 0 && <CutDownload sources={visible} />}
        </div>
        {index >= 0 && (
          <table aria-label={l.nominal + ' ' + label(active)}>
            <thead>
              <tr>
                {columns.map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => {
                const c = clock(s)!
                const values = [
                  number(c.actual),
                  number(c.delta),
                  s.tick,
                  number(s.step),
                  number(c.spacing),
                  s.unit,
                ]
                return (
                  <tr key={s.id}>
                    <th scope="row">
                      <button
                        className="link ev-inspect"
                        aria-haspopup="dialog"
                        title={t(
                          'Ver detalle de la fuente',
                          'View source details',
                          'Quellendetails anzeigen',
                        )}
                        onClick={() => inspect(s)}
                      >
                        <span>
                          {translate('name', s.name)} · {s.sourceVersion}
                        </span>
                        <Eye size={15} aria-hidden="true" />
                      </button>
                    </th>
                    {values.map((value, i) => (
                      <td key={columns[i + 1]} data-label={columns[i + 1]}>
                        {value}
                        {i === 1 && !c.within && <small>{l.outside}</small>}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
      {visible.map(children)}
    </>
  )
}
