import { createRemoteJWKSet, jwtVerify } from 'jose'
import { serve, failure, type LabEnv } from './lab.ts'

interface Env extends LabEnv {
  ACCESS_TEAM_DOMAIN: string
  ACCESS_AUD: string
  ALLOWED_EMAILS: string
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
    const members = env.ALLOWED_EMAILS?.split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    if (!team || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team) || !aud || !members?.length) {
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
    if (!members.includes(user)) return failure(403, 'Esta cuenta no tiene acceso al laboratorio.')
    return serve(request, env, user, false, new Set(members).size > 1)
  },
}
