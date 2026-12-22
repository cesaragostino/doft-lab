import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { parseCsv } from './csv'
import { locale, norm, t } from './data'
import './table.css'

const pageSize = 40

export default function DataTable({ text }: { text: string }) {
  const table = useMemo(() => parseCsv(text), [text])
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const scroll = useRef<HTMLDivElement>(null)
  const index = useMemo(() => table?.rows.map((row) => norm(row.join('\0'))) ?? [], [table])
  const search = norm(query)
  const matches = useMemo(() => {
    const result: number[] = []
    for (let i = 0; i < index.length; i++) if (index[i].includes(search)) result.push(i)
    return result
  }, [index, search])

  useLayoutEffect(() => {
    setQuery('')
    setPage(0)
    if (scroll.current) scroll.current.scrollLeft = 0
  }, [text])
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [page, query, text])

  if (!table)
    return (
      <div className="csv-fallback">
        <p>
          {t(
            'No se pudo mostrar la tabla. Vista parcial del texto.',
            'Table unavailable. Partial text preview.',
            'Tabelle nicht verfügbar. Textauszug.',
          )}
        </p>
        <pre>{text.slice(0, 2000)}</pre>
      </div>
    )

  const last = Math.max(0, Math.ceil(matches.length / pageSize) - 1)
  const current = Math.min(page, last)
  const offset = current * pageSize
  const filter = t('Buscar en la tabla', 'Search table', 'Tabelle durchsuchen')
  const rows = t('Filas', 'Rows', 'Zeilen')
  const pageLabel = t('Página', 'Page', 'Seite')
  const move = (label: string, destination: number, Icon: typeof ChevronLeft) => (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      disabled={destination < 0 || destination > last || destination === current}
      onClick={() => setPage(destination)}
    >
      <Icon />
    </button>
  )
  return (
    <div className="csv">
      <div className="csv-tools">
        <div className="csv-search">
          <Search size={15} />
          <input
            type="search"
            aria-label={filter}
            placeholder={filter}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(0)
            }}
          />
        </div>
        <small role="status">
          {rows} {matches.length.toLocaleString(locale)} / {table.rows.length.toLocaleString(locale)}
        </small>
        {last > 0 && (
          <div className="csv-pages">
            {move(t('Primera página', 'First page', 'Erste Seite'), 0, ChevronFirst)}
            {move(t('Página anterior', 'Previous page', 'Vorherige Seite'), current - 1, ChevronLeft)}
            <span>
              {pageLabel} {current + 1} / {last + 1}
            </span>
            {move(t('Página siguiente', 'Next page', 'Nächste Seite'), current + 1, ChevronRight)}
            {move(t('Última página', 'Last page', 'Letzte Seite'), last, ChevronLast)}
          </div>
        )}
      </div>
      <div
        className="csv-scroll"
        ref={scroll}
        tabIndex={0}
        role="region"
        aria-label={t('Tabla de datos', 'Data table', 'Datentabelle')}
      >
        <table>
          <thead>
            <tr>
              <th scope="col" aria-label={t('Fila', 'Row', 'Zeile')}>
                #
              </th>
              {table.header.map((name, i) => (
                <th scope="col" key={i}>
                  {name || t('Columna', 'Column', 'Spalte') + ' ' + (i + 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matches.slice(offset, offset + pageSize).map((i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                {table.rows[i].map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!matches.length && (
        <p className="csv-empty">
          {t('Sin filas para mostrar.', 'No rows to display.', 'Keine Zeilen zum Anzeigen.')}
        </p>
      )}
    </div>
  )
}
