import { t } from './data'

export function resultTemplate() {
  const grid = (header: string[], rows: string[]) =>
    [header, header.map(() => '---'), ...rows.map((s) => header.map((_, i) => (i === 0 ? s : '')))]
      .map((c) => '| ' + c.join(' | ') + ' |')
      .join('\n')
  return [
    grid(
      [
        t('Premisa', 'Premise', 'Voraussetzung'),
        t('Criterio de la medición', 'Measurement rule', 'Messregel'),
      ],
      [
        t('Fuente y versión', 'Source and version', 'Quelle und Version'),
        t('Población y exclusiones', 'Population and exclusions', 'Grundgesamtheit und Ausschlüsse'),
        t(
          'Variable, unidad y umbral',
          'Variable, unit and threshold',
          'Messgröße, Einheit und Schwelle',
        ),
        t(
          'Ventana, tiempos efectivos y tolerancia',
          'Window, recorded times and tolerance',
          'Zeitfenster, Messzeiten und Toleranz',
        ),
        t(
          'Confirmación, empates y ausencias',
          'Confirmation, ties and missing events',
          'Bestätigung, Gleichstände und fehlende Ereignisse',
        ),
      ],
    ),
    '## ' + t('Resultados', 'Results', 'Ergebnisse'),
    grid(
      [
        t('Medida', 'Measure', 'Kennzahl'),
        t('Casos', 'Count', 'Anzahl'),
        t('Total válido', 'Eligible total', 'Gültige Fälle'),
        t('Valor y unidad', 'Value and unit', 'Wert und Einheit'),
      ],
      ['', ''],
    ),
    '## ' +
      t('Lectura del Lab y límites', 'Lab interpretation and limitations', 'Laborbefund und Grenzen'),
    '',
  ].join('\n\n')
}
