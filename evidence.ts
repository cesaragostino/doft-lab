// A source identifies a measurement, or a document when the clock fields are blank.
// Preserve the decimal scale (including trailing zeros) on disk and in exports.
export const clockFields = ['nominal', 'tick', 'step', 'stride', 'tolerance', 'unit'] as const
export const sourceFields = {
  name: 160,
  sourceVersion: 100,
  locator: 500,
  sha256: 64,
  method: 3000,
  nominal: 28,
  tick: 18,
  step: 28,
  stride: 18,
  tolerance: 28,
  unit: 32,
}
export type SourceFields = Record<keyof typeof sourceFields, string>
type Stamp = { author: string; createdAt: string }
export type Source = SourceFields & Stamp & { id: string }
export type SourceLink = Stamp & { studyId: string; revision: number; sourceId: string }
export const outcomes = ['untested', 'inconclusive', 'supported', 'unsupported'] as const
export const assessmentFields = {
  umfVersion: 80,
  claim: 1200,
  origin: 300,
  horizon: 300,
  metric: 500,
  baseline: 500,
  holdout: 500,
  reason: 3000,
}
export type AssessmentFields = Record<keyof typeof assessmentFields, string> & {
  result: (typeof outcomes)[number]
}
export type Assessment = AssessmentFields & Stamp & { id: string; entryId: string; edition: number }
export interface Evidence {
  sources: Source[]
  sourceLinks: SourceLink[]
  assessments: Assessment[]
}

function validFields<T extends Record<string, number>>(s: Record<keyof T, string>, limits: T) {
  return Object.keys(limits).every((key) => {
    const v = s[key as keyof T]
    return (
      typeof v === 'string' && v === v.trim() && v.length <= limits[key] && !/[\0\ud800-\udfff]/u.test(v)
    )
  })
}
export function validAssessment(a: AssessmentFields) {
  return (
    validFields(a, assessmentFields) &&
    outcomes.includes(a.result) &&
    !!a.umfVersion &&
    !!a.claim &&
    !!a.reason &&
    (a.result === 'untested' || !!(a.origin && a.horizon && a.metric && a.baseline && a.holdout))
  )
}

const decimal = /^(?:0|[1-9]\d{0,14})(?:\.\d{1,12})?$/
const digits = (s: string) => (s.split('.')[1] || '').length
export function clock(s: Pick<SourceFields, (typeof clockFields)[number]>) {
  if (
    ![s.nominal, s.step, s.tolerance].every((x) => decimal.test(x)) ||
    !/^(0|[1-9]\d{0,17})$/.test(s.tick) ||
    !/^[1-9]\d{0,17}$/.test(s.stride) ||
    !s.unit
  )
    return null
  const scale = Math.max(digits(s.nominal), digits(s.step), digits(s.tolerance))
  const units = (x: string) => BigInt(x.replace('.', '')) * 10n ** BigInt(scale - digits(x))
  const step = units(s.step)
  if (step <= 0n) return null
  const actual = BigInt(s.tick) * step
  const delta = actual - units(s.nominal)
  function format(value: bigint, places: number) {
    const str = (value < 0n ? -value : value).toString().padStart(scale + 1, '0')
    return (
      (value < 0n ? '-' : '') +
      str.slice(0, str.length - scale) +
      (places ? '.' + str.slice(str.length - scale, str.length - scale + places) : '')
    )
  }
  return {
    actual: format(actual, digits(s.step)),
    delta: format(delta, Math.max(digits(s.nominal), digits(s.step))),
    spacing: format(step * BigInt(s.stride), digits(s.step)),
    within: (delta < 0n ? -delta : delta) <= units(s.tolerance),
  }
}
export function validSource(s: SourceFields) {
  return (
    validFields(s, sourceFields) &&
    !!s.name &&
    !!s.sourceVersion &&
    !!s.locator &&
    !!s.method &&
    (!s.sha256 || /^[a-f0-9]{64}$/.test(s.sha256)) &&
    (clockFields.every((k) => !s[k]) || !!clock(s))
  )
}
