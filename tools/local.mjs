import { mkdirSync, lstatSync } from 'node:fs'
import { resolve } from 'node:path'
import { localCommands, localConfig, restoreDirectory } from './local-config.mjs'

const demo = process.argv[2] === '--demo'
const smoke = process.argv[2] === '--smoke'
const restored = process.argv[2] === '--restored'
const mode = demo ? 'demo' : smoke ? 'smoke' : restored ? 'restored' : 'localapp'
const port = demo ? 8790 : smoke ? 8791 : restored ? 8788 : 8787
const config = '.wrangler-' + mode + '.jsonc'
const target = 'dist-' + (mode === 'localapp' ? 'local' : mode)
const dir = restored
  ? restoreDirectory(process.argv[3])
  : resolve('.wrangler', mode, smoke ? String(process.pid) : '.')
if (restored) {
  const stat = (p) => lstatSync(p, { throwIfNoEntry: false })
  if (
    !stat(dir)?.isDirectory() ||
    !stat(resolve(dir, 'complete'))?.isFile() ||
    !stat(resolve(dir, 'v3', 'd1'))?.isDirectory()
  ) {
    console.error('No se encontró una restauración completa con ese nombre.')
    process.exit(1)
  }
  console.log('Abriendo copia local', process.argv[3], 'en http://127.0.0.1:8788')
} else mkdirSync(dir, { recursive: true })
localConfig(config, mode, target)
const { run, wrangler, migrate } = localCommands(config, dir)
run('vite/bin/vite.js', ['build', '--outDir', target, '--mode', mode])
migrate()
if (demo) wrangler(['d1', 'execute', 'DB', '--file', 'tools/demo.sql'])
wrangler([
  'dev',
  '--ip',
  '127.0.0.1',
  '--port',
  String(port),
  '--inspector-port',
  String(port + 1000),
  '--no-show-interactive-dev-session',
])
