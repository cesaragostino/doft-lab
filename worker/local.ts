// Separate entry point for the local emulator. Never deploy this file.
import { serve, failure, type LabEnv } from './lab.ts'

export default {
  async fetch(request: Request, env: LabEnv): Promise<Response> {
    const url = new URL(request.url)
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || request.headers.get('Host') !== url.host) {
      return failure(403, 'Disponible únicamente en este equipo.')
    }
    return serve(request, env, 'local@localhost', true)
  },
}
