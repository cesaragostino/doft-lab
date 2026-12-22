// Use only the disposable local instance started with npm run dev:smoke.
import { chromium } from 'playwright-core'
import { ZipReader, Uint8ArrayReader, TextWriter } from '@zip.js/zip.js'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const failures = []
page.on('pageerror', (e) => failures.push(e.message))
page.on('console', (e) => {
  if (e.type() === 'error') failures.push(e.text())
})
page.setDefaultTimeout(6000)
const click = async (s) => page.locator(s).click()
const button = (name) => page.getByRole('button', { name, exact: true }).click()
const fill = async (title, body) => {
  await page.fill('dialog input[data-start]', title)
  await page.fill('dialog textarea', body)
}
const submit = async () => {
  await click('dialog button[type=submit]')
  await page.waitForSelector('dialog', { state: 'detached' })
}
const file = async (selector) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), click(selector)])
  return readFile(await dl.path(), 'utf8')
}
const zip = page.getByTestId('export-zip')
async function cancelBackup(action) {
  // Hold the first attachment until the UI aborts the operation, even on a fast local server.
  const gate = Promise.withResolvers()
  const files = '**/api/files/*'
  await page.route(
    files,
    async (route) => {
      await gate.promise
      await route.continue()
    },
    { times: 1 },
  )
  const [request] = await Promise.all([page.waitForRequest(files), zip.click()])
  await page.getByRole('progressbar').waitFor()
  const stopped = page.waitForEvent('requestfailed', (req) => req === request)
  await button(action)
  gate.resolve()
  await stopped
}
async function checkBackup(download, data, attachment) {
  assert.match(download.suggestedFilename(), /^doft-lab-\d{4}-\d{2}-\d{2}\.zip$/)
  const reader = new ZipReader(new Uint8ArrayReader(await readFile(await download.path())))
  try {
    const entries = await reader.getEntries()
    const text = (path) => entries.find((e) => e.filename === path).getData(new TextWriter())
    const { studies, history, entries: journal, approvals, files } = data
    assert.deepEqual(JSON.parse(await text('records.json')), {
      studies,
      history,
      entries: journal,
      approvals,
      files,
    })
    const path = 'attachments/' + attachment.id + '.csv'
    assert.equal(await text(path), 't,y\n0,1')
    assert.ok((await text('bitacora.md')).includes('[tabla.csv](' + path + ')'))
    assert.ok(JSON.parse(await text('manifest.json')).items.some((item) => item.path === path))
  } finally {
    await reader.close()
  }
  await mkdir('test-results', { recursive: true })
  await download.saveAs('test-results/doft-lab-smoke.zip')
}
const title = 'Secuencia ' + Date.now()
try {
  await page.goto('http://127.0.0.1:8791')
  const res = await page.request.get('http://127.0.0.1:8791/api/state')
  const state = await res.json()
  assert.equal(state.local, true)
  assert.equal(state.user, 'local@localhost')
  assert.ok(state.studies.every((s) => s.title.startsWith('Secuencia ')))
  await page.locator('.heading').getByRole('button', { name: 'Nuevo estudio' }).click()
  await fill(title, '¿Qué evento ocurre primero?')
  await page.selectOption('dialog select', 'active')
  await submit()
  await page.getByRole('heading', { name: title }).waitFor()
  await button('Aprobar versión')
  await submit()
  await page.getByText('Aprobaste esta versión').waitFor()
  await button('Editar')
  await fill(title, '¿Qué cambia al invertir los eventos?')
  await submit()
  await page.getByText('Sin aprobaciones para esta versión').waitFor()
  await button('Historial')
  await page.locator('summary').last().click()
  await page.waitForSelector('details:last-child .stamp')
  await button('Cerrar')
  console.log('OK · crear, aprobar, editar y consultar el historial')
  await button('Nueva entrada')
  await fill('Medición de ' + title, 'Tiempo $t=2x$\n\n|a|b|\n|---|---|\n|1|2|')
  await button('Vista previa')
  await page.waitForSelector('dialog .katex')
  await page.waitForSelector('dialog table')
  await submit()
  await page.waitForSelector('.entry')
  await click('.tabs a[href$="/findings"]')
  await button('Nuevo hallazgo')
  await fill('Sin diferencia', 'No encontramos evidencia suficiente.')
  await page.selectOption('dialog .fieldsrow select:last-of-type >> nth=1', 'inconclusive')
  await submit()
  await page.waitForSelector('.inconclusive')
  console.log('OK · entrada, ecuación, tabla y resultado inconcluso')
  await click('.tabs a[href$="/files"]')
  await button('Adjuntar archivo')
  await page.setInputFiles('input[type=file]', {
    name: 'tabla.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('t,y\n0,1'),
  })
  await submit()
  assert.equal(await file('.filerow a[download]'), 't,y\n0,1')
  await page.reload()
  await page.waitForSelector('.filerow')
  await button('Buscar')
  await page.fill('dialog input', 'medicion de ' + title)
  await click('dialog .result')
  await page.waitForSelector('article .katex')
  await button('Cerrar')
  await button('Exportar')
  const data = JSON.parse(await file('dialog .option:first-of-type'))
  const id = data.studies.find((s) => s.title === title).id
  assert.equal(data.entries.filter((e) => e.studyId === id && e.revision === 2).length, 2)
  assert.equal(data.files.filter((f) => f.studyId === id).length, 1)
  assert.ok((await file('dialog .option:last-of-type')).includes(title))
  console.log('OK · CSV, persistencia, búsqueda, JSON y Markdown')
  const downloads = []
  page.on('download', (dl) => downloads.push(dl))
  await cancelBackup('Cancelar')
  await page.getByText('Copia cancelada.').waitFor()
  await cancelBackup('Cerrar')
  await button('Exportar')
  assert.equal(downloads.length, 0)
  const [backup] = await Promise.all([page.waitForEvent('download'), zip.click()])
  await page.getByText(/Descarga solicitada/).waitFor()
  await checkBackup(
    backup,
    data,
    data.files.find((f) => f.studyId === id),
  )
  await button('Cerrar')
  console.log('OK · cancelar, cerrar y volver a descargar un ZIP completo para usar sin conexión')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('.lang')
  await page.getByRole('button', { name: 'Attach file' }).waitFor()
  await button('Menu')
  await button('Export')
  await page.getByRole('heading', { name: 'Full backup · ZIP' }).waitFor()
  await page.getByRole('button', { name: 'Download ZIP' }).waitFor()
  assert.ok(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await button('Close')
  await button('Menu')
  await click('.mainnav a[href="#/home"]')
  await page.getByRole('heading', { name: 'Overview' }).waitFor()
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.equal(downloads.length, 1)
  assert.deepEqual(failures, [])
  console.log('OK · vista móvil e inglés')
} catch (e) {
  console.error(failures, await page.locator('[role=alert]').allTextContents())
  throw e
} finally {
  await browser.close()
}
