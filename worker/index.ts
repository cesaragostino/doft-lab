import { createRemoteJWKSet, jwtVerify } from 'jose'
import { serve, failure, type LabEnv, type ReadingGrant } from './lab.ts'

interface Env extends LabEnv {
  ACCESS_TEAM_DOMAIN: string
  ACCESS_AUD: string
  ALLOWED_EMAILS: string
  REVIEWER_TRIALS?: string
  READER_PACKAGES?: string
}

const validId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id)
const validIds = (ids: unknown): ids is string[] =>
  Array.isArray(ids) && ids.every(validId) && new Set(ids).size === ids.length

function validPackages(items: unknown): items is ReadingGrant[] {
  if (!Array.isArray(items)) return false
  const seen = new Set<string>()
  for (const item of items) {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      Object.keys(item).length !== 4 ||
      !validId(item.studyId) ||
      !Number.isSafeInteger(item.revision) ||
      item.revision < 1 ||
      !validIds(item.entries) ||
      !item.entries.length ||
      !validIds(item.files)
    )
      return false
    const key = item.studyId + ':' + item.revision
    if (seen.has(key)) return false
    seen.add(key)
  }
  return true
}

// A reader may also review tests. Neither role can overlap with the editor list.
function grantMap<T>(
  raw: string | undefined,
  members: ReadonlySet<string>,
  valid: (items: unknown) => items is T[],
  fieldsPerItem: number,
) {
  const grants = new Map<string, T[]>()
  if (raw === undefined) return grants
  if (typeof raw !== 'string') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  let keyCount = 0
  for (const [key, items] of Object.entries(parsed)) {
    const email = key.toLowerCase()
    if (
      email.length > 320 ||
      !/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(email) ||
      members.has(email) ||
      grants.has(email) ||
      !valid(items) ||
      !items.length
    )
      return null
    grants.set(email, items)
    keyCount += 1 + items.length * fieldsPerItem
  }
  // JSON.parse discards duplicate keys. No validated key or value contains
  // colons, so these must correspond exactly to the surviving object fields.
  return raw.split(':').length === keyCount + 1 ? grants : null
}

// Reuse the Access signing keys, including jose's rotation handling, per isolate.
let keys: ReturnType<typeof createRemoteJWKSet> | undefined
let issuer: string | undefined

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const team = env.ACCESS_TEAM_DOMAIN?.trim()
      .toLowerCase()
      .replace(/^https:\/\//, '')
      .replace(/\/$/, '')
    const aud = env.ACCESS_AUD?.trim()
    const members = new Set(
      env.ALLOWED_EMAILS?.split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    )
    const reviewers = grantMap(env.REVIEWER_TRIALS, members, validIds, 0)
    const readers = grantMap(env.READER_PACKAGES, members, validPackages, 4)
    if (
      !team ||
      !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team) ||
      !aud ||
      !members.size ||
      !reviewers ||
      !readers
    ) {
      return failure(503, 'Falta configurar el acceso privado.')
    }
    const token = request.headers.get('Cf-Access-Jwt-Assertion')
    if (!token) return failure(401, 'Ingresá con Cloudflare Access.')
    let user: string
    try {
      const expected = 'https://' + team
      if (!keys || issuer !== expected) {
        keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', expected))
        issuer = expected
      }
      const { payload } = await jwtVerify(token, keys, {
        issuer: expected,
        audience: aud,
        algorithms: ['RS256'],
        requiredClaims: ['exp', 'iat', 'sub', 'email', 'type'],
      })
      if (payload.type !== 'app' || typeof payload.email !== 'string' || !payload.sub) {
        return failure(403, 'Se necesita una cuenta personal.')
      }
      user = payload.email.trim().toLowerCase()
    } catch {
      return failure(401, 'No se pudo validar tu sesión. Volvé a ingresar.')
    }
    if (members.has(user)) return serve(request, env, user, false, members.size > 1)
    const trials = reviewers.get(user)
    const packages = readers.get(user)
    if (!trials && !packages) return failure(403, 'Esta cuenta no tiene acceso al laboratorio.')
    return serve(request, env, user, false, false, { trials: trials ?? [], packages: packages ?? [] })
  },
}
