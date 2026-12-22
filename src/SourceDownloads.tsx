import { useState } from 'react'
import { Download, FileArchive, FileSpreadsheet } from 'lucide-react'
import type { Source } from '../evidence'
import type { Lab } from './components'
import { fileUrl, save, size, t } from './data'
import { sourceCsv } from './sourceExport'

function download(name: string, sources: Source[]) {
  save(name + '.csv', sourceCsv(sources), 'text/csv')
}

export function RecordDownload({ source, primary = false }: { source: Source; primary?: boolean }) {
  return (
    <button
      className={primary ? 'primary' : 'link'}
      onClick={() => download('DOFT-' + source.id, [source])}
    >
      <Download size={15} />
      {t('Descargar registro', 'Download record', 'Datensatz herunterladen')} · CSV
    </button>
  )
}

export function CutDownload({ sources }: { sources: Source[] }) {
  return (
    <button className="link" onClick={() => download('DOFT-t-' + sources[0].nominal, sources)}>
      <Download size={15} />
      {t('Descargar corte', 'Download time point', 'Zeitpunkt herunterladen')} · CSV
    </button>
  )
}

export function SourceDownloads({
  lab,
  studyId,
  rows,
  filtered,
}: {
  lab: Lab
  studyId?: string
  rows: Source[]
  filtered: boolean
}) {
  const [selected, choose] = useState('')
  // Offer only existing study ZIPs. Never synthesize a package from the workspace backup.
  const ids = new Set(rows.map((s) => s.id))
  const studies = new Set(
    lab.data.sourceLinks.filter((link) => ids.has(link.sourceId)).map((link) => link.studyId),
  )
  const packs = lab.data.files.filter(
    (f) => /\.zip$/i.test(f.name) && (studyId ? f.studyId === studyId : studies.has(f.studyId)),
  )
  const pack = packs.find((f) => f.id === selected) ?? packs[0]
  if (!pack && !rows.length) return null
  const studyTitle = (id: string) => lab.label('title', lab.studies.find((s) => s.id === id)?.title)
  return (
    <div className="box ev-downloads">
      {pack && (
        <div className="ev-package">
          <FileArchive size={23} aria-hidden="true" />
          <div className="ev-package-info">
            <b>{t('Paquete del estudio', 'Study package', 'Studienpaket')}</b>
            {packs.length > 1 ? (
              <select
                aria-label={t('Paquete del estudio', 'Study package', 'Studienpaket')}
                value={pack.id}
                onChange={(e) => choose(e.target.value)}
              >
                {packs.map((f) => {
                  return (
                    <option key={f.id} value={f.id}>
                      {studyTitle(f.studyId)} · {f.name}
                    </option>
                  )
                })}
              </select>
            ) : (
              <small>
                {!studyId && studyTitle(pack.studyId) + ' · '}
                {pack.name} · {size(pack.size)}
              </small>
            )}
          </div>
          <a className="secondary" href={fileUrl(pack.id)} download={pack.name}>
            <Download size={16} />
            {t('Descargar ZIP', 'Download ZIP', 'ZIP herunterladen')}
          </a>
        </div>
      )}
      {rows.length > 0 && (
        <button
          className="secondary ev-csv"
          onClick={() => download(filtered ? 'DOFT-selection' : 'DOFT-catalog', rows)}
        >
          <FileSpreadsheet size={16} />
          {filtered
            ? t('Resultados CSV', 'Results CSV', 'Treffer als CSV')
            : t('Catálogo CSV', 'Catalogue CSV', 'Katalog als CSV')}{' '}
          · {rows.length}
        </button>
      )}
    </div>
  )
}
