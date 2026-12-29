import type { Lab } from './components'
import { codes, type Station, type StationRecord } from '../stations'
import { t } from './data'
import './stations.css'

const names: Record<Station, [string, string, string]> = {
  E1: ['Vínculos y memoria', 'Links and memory', 'Verbindungen und Gedächtnis'],
  E2: [
    'Individuos y roles dinámicos',
    'Individuals and dynamic roles',
    'Individuen und dynamische Rollen',
  ],
  E3: ['Formación de grumos', 'Cluster formation', 'Clusterbildung'],
  E4: ['Atractores y regímenes', 'Attractors and regimes', 'Attraktoren und Regime'],
  E5: ['Orden del vacío', 'Order in the vacuum', 'Ordnung im Vakuum'],
  E6: [
    'Respuesta al campo y su historia',
    'Response to the field and its history',
    'Reaktion auf das Feld und seine Vorgeschichte',
  ],
  E7: ['Tiempo relacional y relojes', 'Relational time and clocks', 'Relationale Zeit und Uhren'],
  E8: ['Propagación y llegadas', 'Propagation and arrivals', 'Ausbreitung und Ankunftszeiten'],
  E9: ['Orden y geometría', 'Order and geometry', 'Reihenfolge und Geometrie'],
  E10: ['Balance de energía', 'Energy balance', 'Energiebilanz'],
}
export const stationName = (c: Station) => c + ' · ' + t(...names[c])

export function Stations({
  lab,
  record,
  full = false,
}: {
  lab: Lab
  record?: StationRecord
  full?: boolean
}) {
  if (!record || lab.data.reviewer) return null
  const tags = lab.stations(record)
  if (!tags.length) return null
  return (
    <span className={'stations' + (full ? ' stations-full' : '')}>
      {tags.map((c) => (
        <span key={c} className="station-code" title={stationName(c)} aria-label={stationName(c)}>
          {full ? stationName(c) : c}
        </span>
      ))}
    </span>
  )
}

// A branch is relevant if any of its records is. Do not copy a study's
// stations to individual tests or vice versa.
export function stationBranches(lab: Lab) {
  const branches = new Map<Station, Set<string>>()
  function add(id: string, record: StationRecord) {
    for (const code of lab.stations(record)) {
      if (!branches.has(code)) branches.set(code, new Set())
      branches.get(code)!.add(id)
    }
  }
  if (lab.hasStations && !lab.data.reviewer) {
    for (const study of lab.studies) add(study.id, study)
    const parents = new Map<string, string>()
    for (const e of lab.data.entries) {
      parents.set(e.id, e.studyId)
      add(e.studyId, e)
    }
    for (const a of lab.data.assessments) {
      const parent = parents.get(a.entryId)
      if (parent) add(parent, a)
    }
  }
  return { branches, choices: codes.filter((code) => branches.has(code)) }
}
