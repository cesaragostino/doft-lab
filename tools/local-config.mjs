import { spawnSync } from 'node:child_process'
import { writeFileSync, lstatSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

export function restoreDirectory(name) {
  if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,60}$/.test(name))
    throw new Error('Usá un nombre de copia de hasta 61 letras, números o guiones.')
  const root = resolve('.wrangler', 'restores')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  if (!lstatSync(root).isDirectory()) throw new Error('Revisá la carpeta de restauraciones.')
  return resolve(root, name)
}

export function localConfig(config, mode, target) {
  writeFileSync(
    config,
    JSON.stringify({
      name: 'doft-lab-' + mode,
      main: './worker/local.ts',
      compatibility_date: '2026-06-01',
      workers_dev: false,
      preview_urls: false,
      ...(target && { assets: { directory: target, binding: 'ASSETS', run_worker_first: true } }),
      d1_databases: [
        {
          binding: 'DB',
          database_name: 'lab-' + mode,
          database_id: 'local-' + mode,
          migrations_dir: './migrations',
        },
      ],
      ...(mode === 'smoke'
        ? { kv_namespaces: [{ binding: 'ATTACHMENTS', id: 'smoke-files' }] }
        : { r2_buckets: [{ binding: 'BUCKET', bucket_name: 'files-' + mode }] }),
    }),
  )
}

export function localCommands(config, dir) {
  const common = ['--config', config, '--local', '--persist-to', dir]
  function run(program, args) {
    const r = spawnSync(process.execPath, [resolve('node_modules', program), ...args], {
      stdio: 'inherit',
      env: {
        ...process.env,
        X_LOCAL_EXPLORER: 'false',
        X_LOCAL_OBSERVABILITY: 'false',
        WRANGLER_SEND_ERROR_REPORTS: 'false',
        WRANGLER_HIDE_BANNER: 'true',
        WRANGLER_SEND_METRICS: 'false',
        WRANGLER_LOG_PATH: resolve(dir, 'wrangler.log'),
        CI: '1',
      },
    })
    if (r.error) throw r.error
    if (r.status !== 0) throw new Error('No se pudo completar el proceso local.')
  }
  const wrangler = (args) => run('wrangler/bin/wrangler.js', [...args, ...common])
  return { run, wrangler, migrate: () => wrangler(['d1', 'migrations', 'apply', 'DB']) }
}
