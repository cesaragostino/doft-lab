import {
  ArrowUpRight,
  Box,
  ChartNoAxesCombined,
  ClipboardList,
  Globe,
  Network,
  Shapes,
  Table2,
  Waves,
} from 'lucide-react'
import { t } from './data'

export function PublicLinks({ close }: { close: () => void }) {
  const sections = [
    {
      title: t('Sitio público', 'Public website', 'Öffentliche Website'),
      links: [
        ['/', Globe, t('Portada de DOFT', 'DOFT home', 'DOFT-Startseite')],
        ['/#study07', Network, t('Estudio 07', 'Study 07', 'Studie 07')],
        [
          '/arrival-map-test/',
          Shapes,
          t('Geometría · mapa de llegadas', 'Geometry · arrival map', 'Geometrie · Ankunftskarte'),
        ],
        ['/lab/caldo3d/', Box, t('Visor τ en 3D', '3D τ viewer', '3D-Ansicht von τ'), 'es'],
        ['/dynamics/', Waves, t('Dinámica', 'Dynamics', 'Dynamik')],
      ],
    },
    {
      title: t('Tablas', 'Tables', 'Tabellen'),
      links: [
        [
          '/arrival-map-test/#where-things-stand',
          ClipboardList,
          t(
            'Prueba de geometría · 20 preguntas',
            'Geometry test · 20 questions',
            'Geometrietest · 20 Fragen',
          ),
        ],
        [
          '/arrival-map-test/#the-test-as-we-understood-it',
          Table2,
          t('Criterios UMF', 'UMF criteria', 'UMF-Kriterien'),
        ],
        [
          '/#north',
          ChartNoAxesCombined,
          t(
            'Norte · evidencia y rivales',
            'North · evidence and rivals',
            'Nordziel · Befunde und Alternativen',
          ),
        ],
      ],
    },
  ] as const
  const hint = t(
    'Los enlaces se abren en otra pestaña.',
    'Links open in a new tab.',
    'Links öffnen sich in einem neuen Tab.',
  )
  return (
    <nav className="site-links" aria-label="DOFT.space" aria-describedby="site-hint">
      {sections.map(({ title, links }) => (
        <section key={title}>
          <h3 className="eyebrow">{title}</h3>
          {links.map(([path, Icon, label, lang = 'en']) => (
            <a
              key={path}
              href={'https://doft.space' + path}
              hrefLang={lang}
              target="_blank"
              rel="noopener noreferrer"
              onClick={close}
            >
              <Icon size={17} />
              <span>{label}</span>
              <small>{lang.toUpperCase()}</small>
              <ArrowUpRight size={15} />
            </a>
          ))}
        </section>
      ))}
      <small id="site-hint">{hint}</small>
    </nav>
  )
}
