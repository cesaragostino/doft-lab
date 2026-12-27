import { useEffect, useState } from 'react'
import { ArrowDownRight, CalendarDays, Link2, Search } from 'lucide-react'
import { readGlossary, type Term } from '../glossary'
import { language, t, norm, request } from './data'
import './glossary.css'

const sections = () => ({
  model: t('Modelo', 'Model', 'Modell'),
  methods: t('Métodos y redes', 'Methods and networks', 'Methoden und Netzwerke'),
  measures: t('Mediciones', 'Measurements', 'Messgrößen'),
  reading: t('Lectura de resultados', 'Reading results', 'Ergebnisse einordnen'),
})

function Layers({ names }: { names: string[] }) {
  const exchange = t('Intercambio', 'Exchange', 'Austausch')
  return (
    <svg viewBox="0 0 324 158" role="img" aria-label={exchange + ' · ' + names.join(' ↔ ')}>
      {names.map((name, i) => {
        const color = ['#09786e', '#3f67a4', '#9a601d'][i]
        return (
          <g key={i} transform={'translate(10,' + (6 + i * 56) + ')'}>
            <rect
              width="178"
              height="34"
              rx="17"
              fill={color}
              fillOpacity=".08"
              stroke={color}
              strokeOpacity=".38"
            />
            <text x="14" y="22" fontWeight="650" fill={color}>
              {name}
            </text>
            <path d="M44 8V26" stroke={color} opacity=".21" />
            <path
              d={
                [
                  'M58 17q13 -20 26 0t26 0t26 0t26 0',
                  'M58 17q17 19 34 0t34 0t34 0',
                  'M58 17q9 -17 18 0t18 0t18 0t18 0t18 0t18 0',
                ][i]
              }
              stroke={color}
              strokeLinecap="round"
              fill="none"
            />
            {i < 2 && (
              <path
                d="M89 37v16m-4 -12 4 -4 4 4m-8 8 4 4 4 -4"
                stroke="#415e69"
                strokeLinejoin="round"
                fill="none"
              />
            )}
          </g>
        )
      })}
      <path d="M111 51h92v56h-92" fill="none" stroke="#93aaa9" strokeDasharray="3 3" />
      <text x="212" y="84" fill="#405860" fontSize="13">
        {exchange}
      </text>
    </svg>
  )
}

function Cluster({ name }: { name: string }) {
  const points = [
    [87, 40],
    [43, 108],
    [128, 108],
    [226, 24],
    [289, 80],
    [226, 137],
  ]
  return (
    <svg viewBox="0 0 324 158" role="img" aria-label={name}>
      <path
        d="M65 22Q87 -4 109 22L156 96Q170 133 131 136H39Q4 134 17 98Z"
        fill="#e0f2ee"
        stroke="#339288"
        strokeDasharray="4 4"
      />
      {points.map(([x, y], i) =>
        points
          .slice(0, i)
          .map(([a, b], j) => (
            <line key={i + '-' + j} x1={x} y1={y} x2={a} y2={b} stroke={i < 3 ? '#07756c' : '#c9d8df'} />
          )),
      )}
      {points.map(([x, y], i) => (
        <g key={i} transform={'translate(' + x + ',' + y + ')'} stroke={i < 3 ? '#07756c' : '#69859b'}>
          <circle r="15" fill="white" />
          {[-6, 0, 6].map((d) => (
            <path key={d} d={'M-7 ' + d + 'h14'} strokeLinecap="round" />
          ))}
        </g>
      ))}
    </svg>
  )
}

function Guide({ rows }: { rows: Term[] }) {
  const titles = new Map(rows.map((r) => [r.id, r[language]]))
  const layers = titles.get('layers')?.[0].split(' · ')
  const unit = titles.get('unit'),
    group = titles.get('group'),
    network = titles.get('network'),
    evolution = titles.get('evolution')
  const dates = rows.filter((r) => r.group === 'history')
  const intro = titles.get('theory')
  return (
    <>
      {intro && (
        <p className="gl-intro">
          <strong>{intro[0]}</strong> · {intro[1]}
        </p>
      )}
      {unit && group && network && layers?.length === 3 && (
        <div className="box gl-guide">
          <div className="gl-figures">
            <figure>
              <a href="#/glossary/unit">
                {unit[0]}
                <ArrowDownRight size={16} />
              </a>
              <Layers names={layers} />
              <figcaption>
                <a href="#/glossary/layers">{t('Capas', 'Layers', 'Schichten')}</a> ·{' '}
                {t(
                  'Las flechas indican por dónde puede pasar la energía.',
                  'The arrows show where energy can flow.',
                  'Die Pfeile zeigen, wo Energie fließen kann.',
                )}
              </figcaption>
            </figure>
            <figure>
              <a href="#/glossary/network">
                {network[0]}
                <ArrowDownRight size={16} />
              </a>
              <Cluster name={group[0]} />
              <figcaption>
                <a href="#/glossary/group">{group[0]}</a> ·{' '}
                {t(
                  'Cada círculo representa una unidad. Las tres del contorno podrían mantener diferencias de fase estables.',
                  'Each circle represents one unit. The three inside the outline could maintain stable phase differences.',
                  'Jeder Kreis steht für eine Einheit. Die drei umrandeten Einheiten könnten stabile Phasendifferenzen aufweisen.',
                )}
              </figcaption>
            </figure>
          </div>
          <div className="gl-key">
            {evolution && (
              <p>
                <a href="#/glossary/evolution">{evolution[0]}</a> · {evolution[1]}
              </p>
            )}
            <small>
              {t(
                'Esquema conceptual. Las distancias y las ondas son ilustrativas.',
                'Conceptual sketch. Distances and waves are illustrative.',
                'Schematische Darstellung. Abstände und Wellen dienen der Veranschaulichung.',
              )}
            </small>
          </div>
        </div>
      )}
      {dates.length > 0 && (
        <details className="gl-dates">
          <summary>
            <CalendarDays size={16} /> {t('Fechas de referencia', 'Key dates', 'Eckdaten')}
          </summary>
          <dl>
            {dates.map((row) => (
              <div key={row.id}>
                <dt>{row[language][0]}</dt>
                <dd>{row[language][1]}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  )
}

export default function Glossary({ focus }: { focus?: string }) {
  const [rows, setRows] = useState<Term[]>()
  const [attempt, retry] = useState(0)
  const [query, search] = useState('')
  const [group, select] = useState('')
  useEffect(() => {
    let active = true
    request<unknown>('glossary')
      .then((data) => {
        if (active) setRows(readGlossary(data))
      })
      .catch(() => {
        if (active) setRows([])
      })
    return () => {
      active = false
    }
  }, [attempt])
  useEffect(() => {
    select('')
    search('')
    if (!focus || !rows) return
    const frame = requestAnimationFrame(() =>
      document.getElementById('term-' + focus)?.scrollIntoView({ block: 'start' }),
    )
    return () => cancelAnimationFrame(frame)
  }, [focus, rows])
  const needle = norm(query)
  const matches =
    rows?.filter(
      (r) =>
        r.group !== 'history' &&
        (!group || group === r.group) &&
        (!needle || norm([...r.es, ...r.en, ...r.de, ...r.tags].join(' ')).includes(needle)),
    ) ?? []
  const filters = Object.entries(sections()).filter(([key]) => rows?.some((r) => r.group === key))
  const reset = () => {
    select('')
    search('')
  }
  return (
    <div className="gl-page">
      <h1>{t('Glosario', 'Glossary', 'Glossar')}</h1>
      {!rows ? (
        <p aria-busy="true">…</p>
      ) : !rows.length ? (
        <div className="gl-missing box">
          <p>
            {t(
              'No hay términos disponibles para esta sesión.',
              'No terms are available for this session.',
              'Für diese Sitzung sind keine Begriffe verfügbar.',
            )}
          </p>
          <button
            className="link"
            onClick={() => {
              setRows(undefined)
              retry(attempt + 1)
            }}
          >
            {t('Volver a consultar', 'Try again', 'Erneut versuchen')}
          </button>
        </div>
      ) : (
        <>
          <Guide rows={rows} />
          <div className="gl-filters">
            <label>
              <Search size={17} />
              <input
                type="search"
                aria-label={t('Buscar en el glosario', 'Search glossary', 'Glossar durchsuchen')}
                placeholder={t(
                  'Buscar en los tres idiomas…',
                  'Search in all three languages…',
                  'In allen drei Sprachen suchen…',
                )}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <div>
              {[['', t('Todo', 'All', 'Alle')], ...filters].map(([key, title]) => (
                <button key={key} aria-pressed={group === key} onClick={() => select(key)}>
                  {title}
                </button>
              ))}
            </div>
          </div>
          {!matches.length && (
            <p role="status">
              {t('Sin coincidencias.', 'No matches.', 'Keine Treffer.')}{' '}
              <button className="link" onClick={reset}>
                {t('Ver todo', 'Show all', 'Alle anzeigen')}
              </button>
            </p>
          )}
          {filters.map(([key, title]) => {
            const items = matches.filter((r) => r.group === key)
            if (!items.length) return null
            return (
              <section key={key} className="gl-section">
                <h2>{title}</h2>
                <dl className="box">
                  {items.map(({ id, [language]: [name, text] }) => (
                    <div key={id} id={'term-' + id} className={id === focus ? 'gl-selected' : ''}>
                      <dt>
                        <a href={'#/glossary/' + id}>
                          {name} <Link2 size={15} />
                        </a>
                      </dt>
                      <dd>{text}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}
