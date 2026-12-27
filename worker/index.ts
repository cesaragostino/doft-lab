import { createRemoteJWKSet, jwtVerify } from 'jose'
import { serve, failure, type LabEnv } from './lab.ts'

interface Env extends LabEnv {
  ACCESS_TEAM_DOMAIN: string
  ACCESS_AUD: string
  ALLOWED_EMAILS: string
  REVIEWER_TRIALS?: string
}

// An optional JSON object of exact mailboxes and immutable experiment IDs.
// Reject a conflicting setup before granting either role.
function reviewerTrials(raw: string | undefined, members: ReadonlySet<string>) {
  const grants = new Map<string, string[]>()
  if (raw === undefined) return grants
  if (typeof raw !== 'string') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  for (const [key, ids] of Object.entries(parsed)) {
    const email = key.toLowerCase()
    if (
      email.length > 320 ||
      !/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(email) ||
      members.has(email) ||
      grants.has(email) ||
      !Array.isArray(ids) ||
      !ids.length ||
      ids.some((id) => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) ||
      new Set(ids).size !== ids.length
    )
      return null
    grants.set(email, ids)
  }
  // JSON.parse silently keeps the last value of a duplicate key. This flat
  // format permits a colon only between a mailbox and its list of trial IDs.
  return raw.split(':').length === grants.size + 1 ? grants : null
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
    const reviewers = reviewerTrials(env.REVIEWER_TRIALS, members)
    if (
      !team ||
      !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team) ||
      !aud ||
      !members.size ||
      !reviewers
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
    if (!trials) return failure(403, 'Esta cuenta no tiene acceso al laboratorio.')
    return serve(request, env, user, false, false, trials)
  },
}
