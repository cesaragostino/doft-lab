import { openAsBlob } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { checksum } from '../archive.ts'
import { archiveColumns as columns, orderDiscussions } from '../archive-state.ts'
import local from '../worker/local.ts'
import { localCommands, localConfig, restoreDirectory } from './local-config.mjs'
import { readBackup } from './read-backup.mjs'

async function populate(env, blob) {
  const records = await readBackup(blob, async (file, data) => {
    const key = 'attachments/' + file.id
    await env.BUCKET.put(key, await data.arrayBuffer())
    const copy = await env.BUCKET.get(key)
    if (
      !copy ||
      copy.size !== data.size ||
      (await checksum(await copy.blob())) !== (await checksum(data))
    )
      throw new Error('No se pudo recuperar un adjunto.')
  })
  for (const [table, keys] of Object.entries(columns)) {
    const sql =
      'INSERT INTO ' + table + ' (' + keys.join(',') + ') VALUES (' + keys.map(() => '?').join(',') + ')'
    const statement = env.DB.prepare(sql)
    const rows = table === 'discussions' ? orderDiscussions(records.discussions) : records[table]
    for (let i = 0; i < rows.length; i += 50) {
      await env.DB.batch(
        rows.slice(i, i + 50).map((row) => statement.bind(...keys.map((key) => row[key]))),
      )
    }
  }
  const response = await local.fetch(
    new Request('http://127.0.0.1:8788/api/state', { headers: { Host: '127.0.0.1:8788' } }),
    env,
  )
  if (!response.ok) throw new Error('No se pudo consultar la bitácora restaurada.')
  const snapshot = await response.json()
  for (const [table, keys] of Object.entries(columns)) {
    const ordered = (rows) => rows.map((row) => JSON.stringify(keys.map((k) => row[k]))).sort()
    if (!isDeepStrictEqual(ordered(snapshot[table]), ordered(records[table])))
      throw new Error('Diferencia en los registros restaurados de ' + table)
  }
  return records
}

async function restore(blob, name) {
  const dir = restoreDirectory(name)
  const config = '.wrangler-import-' + process.pid + '.jsonc'
  // An exclusive directory plus a final marker prevents overwrites and opening a partial copy.
  try {
    await mkdir(dir, { mode: 0o700 })
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Esa copia ya existe. Elegí un nombre nuevo.')
    throw error
  }
  try {
    localConfig(config, 'restored')
    localCommands(config, dir).migrate()
    process.env.WRANGLER_SEND_METRICS = 'false'
    process.env.WRANGLER_LOG_PATH = resolve(dir, 'wrangler.log')
    const { getPlatformProxy } = await import('wrangler')
    const ctx = await getPlatformProxy({
      configPath: resolve(config),
      persist: { path: resolve(dir, 'v3') },
      remoteBindings: false,
      envFiles: [],
    })
    let records
    try {
      records = await populate(ctx.env, blob)
    } finally {
      await ctx.dispose()
    }
    await writeFile(resolve(dir, 'complete'), new Date().toISOString() + '\n', { flag: 'wx' })
    return records
  } catch (error) {
    await rm(dir, { recursive: true, force: true })
    throw error
  } finally {
    await rm(config, { force: true })
  }
}

const [mode, filename, providedName, ...extra] = process.argv.slice(2)
try {
  const verify = mode === '--verify'
  if ((!verify && mode !== '--restore') || !filename || (verify && providedName) || extra.length)
    throw new Error('Usá npm run verify -- archivo.zip o npm run restore -- archivo.zip [nombre].')
  const blob = await openAsBlob(filename)
  const name = providedName ?? 'copia-' + Date.now()
  const records = verify ? await readBackup(blob) : await restore(blob, name)
  console.log(verify ? 'Copia verificada.' : 'Copia local restaurada y verificada.')
  const count = (rows, one, many) => rows.length + ' ' + (rows.length === 1 ? one : many)
  console.log(
    [
      count(records.studies, 'estudio', 'estudios'),
      count(records.history, 'versión anterior', 'versiones anteriores'),
      count(records.entries, 'entrada', 'entradas'),
      count(records.discussions, 'comentario de prueba', 'comentarios de pruebas'),
      count(records.approvals, 'aprobación', 'aprobaciones'),
      count(records.files, 'adjunto', 'adjuntos'),
      count(records.sources, 'fuente', 'fuentes'),
      count(records.sourceLinks, 'vínculo', 'vínculos'),
      count(records.assessments, 'evaluación', 'evaluaciones'),
      count(records.agenda, 'lista de prioridades', 'listas de prioridades'),
      count(records.development, 'registro de desarrollo', 'registros de desarrollo'),
    ].join(' · '),
  )
  if (!verify) console.log('Para abrirla, ejecutá npm run restored -- ' + name)
} catch (error) {
  console.error('No se pudo completar la operación.', error.message)
  process.exitCode = 1
}
