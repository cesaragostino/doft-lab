import { clock, type Assessment, type Source } from '../evidence'
import type { State } from '../shared'
type Translate = (es: string, en: string, de: string) => string
export function evidenceLabels(t: Translate) {
  return {
    name: t('Fuente y variable', 'Source and variable', 'Quelle und Messgröße'),
    sourceVersion: t('Versión de la fuente', 'Source version', 'Quellenversion'),
    locator: t(
      'Archivo, tramo y fila o referencia',
      'File, segment and row or reference',
      'Datei, Abschnitt und Zeile oder Verweis',
    ),
    sha256: 'SHA-256',
    method: t('Método y procedencia', 'Method and provenance', 'Methode und Herkunft'),
    nominal: t('Tiempo nominal', 'Nominal time', 'Nennzeit'),
    tick: t('Tick absoluto', 'Absolute tick', 'Absoluter Tick'),
    step: t('Duración de un tick', 'Time per tick', 'Dauer eines Ticks'),
    stride: t('Ticks por registro', 'Ticks per record', 'Ticks je Aufzeichnung'),
    tolerance: t('Tolerancia', 'Tolerance', 'Toleranz'),
    unit: t('Unidad de tiempo', 'Time unit', 'Zeiteinheit'),
    umfVersion: t('Versión de UMF', 'UMF version', 'UMF-Version'),
    claim: t(
      'Hipótesis operativa y referencia',
      'Operational hypothesis and reference',
      'Prüfhypothese und Bezug',
    ),
    origin: t(
      'Información disponible al inicio',
      'Information at the outset',
      'Verfügbare Ausgangsdaten',
    ),
    horizon: t('Horizonte de pronóstico', 'Forecast horizon', 'Prognosehorizont'),
    metric: t(
      'Métrica y criterio de decisión',
      'Metric and decision rule',
      'Messgröße und Entscheidungskriterium',
    ),
    baseline: t('Modelo de comparación', 'Baseline model', 'Vergleichsmodell'),
    holdout: t(
      'Datos reservados para validar',
      'Held-out validation data',
      'Zur Prüfung zurückgehaltene Daten',
    ),
    reason: t(
      'Fundamento y efecto sobre el balance',
      'Rationale and impact on the assessment',
      'Begründung und Auswirkung auf die Bilanz',
    ),
    untested: t('Sin prueba de pronóstico', 'Forecast not tested', 'Prognose nicht geprüft'),
    supported: t('Con respaldo', 'Supported', 'Gestützt'),
    unsupported: t('Sin respaldo', 'Unsupported', 'Nicht gestützt'),
    inconclusive: t('Inconcluso', 'Inconclusive', 'Nicht eindeutig'),
    pending: t('Sin revisar', 'Not reviewed', 'Ungeprüft'),
    actual: t('Tiempo efectivo', 'Recorded time', 'Messzeit'),
    spacing: t('Paso de registro', 'Recording interval', 'Aufzeichnungsintervall'),
    outside: t('Fuera de tolerancia', 'Outside tolerance', 'Außerhalb der Toleranz'),
    within: t('Dentro de tolerancia', 'Within tolerance', 'Innerhalb der Toleranz'),
  }
}
export const formatNumber = (v: string, t: Translate) => v.replace('.', t(',', '.', ','))
export const protocol = ['origin', 'horizon', 'metric', 'baseline', 'holdout'] as const
export function evidenceExport(s: State, t: Translate) {
  const labels = evidenceLabels(t)
  const field = (v: Source | Assessment, items: (keyof Source | keyof Assessment)[]) =>
    items
      .flatMap((key) => {
        const value = Reflect.get(v, key)
        return value && key in labels ? ['- ' + labels[key as keyof typeof labels] + ' · ' + value] : []
      })
      .join('\n')
  const title = (id: string, revision: number | null) =>
    [...s.studies, ...s.history].find((x) => x.id === id && x.revision === revision)?.title ??
    s.studies.find((x) => x.id === id)?.title
  const lines: string[] = []
  if (s.sources.length) lines.push('# ' + t('Catálogo de fuentes', 'Source catalogue', 'Quellenkatalog'))
  for (const v of s.sources) {
    const c = clock(v)
    lines.push(
      '## ' + v.name + ' · ' + v.sourceVersion,
      field(v, [
        'locator',
        'method',
        'sha256',
        'nominal',
        'tick',
        'step',
        'stride',
        'tolerance',
        'unit',
      ]),
    )
    if (c)
      lines.push(
        labels.actual +
          ' ' +
          c.actual +
          ' ' +
          v.unit +
          ' · Δ ' +
          c.delta +
          ' · ' +
          labels.spacing +
          ' ' +
          c.spacing +
          ' · ' +
          (c.within ? labels.within : labels.outside),
      )
    for (const link of s.sourceLinks.filter((l) => l.sourceId === v.id))
      lines.push(title(link.studyId, link.revision) + ' · v' + link.revision)
  }
  if (s.assessments.length)
    lines.push('# ' + t('Informe de pronóstico UMF', 'UMF forecast report', 'UMF-Prognosebericht'))
  for (const v of s.assessments) {
    const e = s.entries.find((e) => e.id === v.entryId)!
    lines.push(
      '## ' + title(e.studyId, e.revision) + (e.revision ? ' · v' + e.revision : '') + ' / ' + e.title,
      'UMF ' + v.umfVersion + ' · #' + v.edition + ' · ' + v.createdAt + ' · ' + labels[v.result],
      field(v, ['claim', ...protocol, 'reason']),
    )
  }
  return lines.length ? '\n\n' + lines.join('\n\n') : ''
}
