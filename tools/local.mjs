import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const demo = process.argv.includes('--demo')
const smoke = process.argv.includes('--smoke')
const mode = demo ? 'demo' : smoke ? 'smoke' : 'localapp'
const port = demo ? 8790 : smoke ? 8791 : 8787
const config = '.wrangler-' + mode + '.jsonc'
const target = 'dist-' + (demo ? 'demo' : smoke ? 'smoke' : 'local')
const dir = resolve('.wrangler', mode, smoke ? String(process.pid) : '.')
mkdirSync(dir, { recursive: true })
writeFileSync(
  config,
  JSON.stringify({
    name: 'doft-lab-' + mode,
    main: './worker/local.ts',
    compatibility_date: '2026-06-01',
    workers_dev: false,
    preview_urls: false,
    assets: { directory: target, binding: 'ASSETS', run_worker_first: true },
    d1_databases: [
      {
        binding: 'DB',
        database_name: 'lab-' + mode,
        database_id: 'local-' + mode,
        migrations_dir: './migrations',
      },
    ],
    ...(smoke
      ? { kv_namespaces: [{ binding: 'ATTACHMENTS', id: 'smoke-files' }] }
      : { r2_buckets: [{ binding: 'BUCKET', bucket_name: 'files-' + mode }] }),
  }),
)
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
  if (r.status !== 0) process.exit(r.status ?? 1)
}
const wrangler = (args) => run('wrangler/bin/wrangler.js', args)
run('vite/bin/vite.js', ['build', '--outDir', target, '--mode', mode])
wrangler(['d1', 'migrations', 'apply', 'DB', ...common])
if (demo) wrangler(['d1', 'execute', 'DB', '--file', 'tools/demo.sql', ...common])
wrangler([
  'dev',
  ...common,
  '--ip',
  '127.0.0.1',
  '--port',
  String(port),
  '--inspector-port',
  String(port + 1000),
  '--no-show-interactive-dev-session',
])
