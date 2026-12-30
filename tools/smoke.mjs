// Use only the disposable local instance started with npm run dev:smoke.
import { chromium } from 'playwright-core'
import {
  ZipWriter,
  Uint8ArrayWriter,
  TextReader,
  ZipReader,
  Uint8ArrayReader,
  TextWriter,
} from '@zip.js/zip.js'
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
async function checkBackup(download, data, attachment, expectedText = []) {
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
      sources: data.sources,
      sourceLinks: data.sourceLinks,
      assessments: data.assessments,
      agenda: data.agenda,
      development: data.development,
      discussions: data.discussions,
    })
    const path = 'attachments/' + attachment.id + '.csv'
    assert.equal(await text(path), 't,y\n0,1')
    const journalText = await text('bitacora.md')
    assert.ok(journalText.includes('[tabla.csv](' + path + ')'))
    for (const part of expectedText) assert.ok(journalText.includes(part))
    assert.equal(JSON.parse(await text('manifest.json')).version, 6)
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
  await button('Usar tabla de premisas y resultados')
  await button('Vista previa')
  await page.locator('dialog table').nth(1).waitFor()
  await page.locator('dialog').getByRole('button', { name: 'Editar' }).click()
  await fill('Sin diferencia', 'No encontramos evidencia suficiente.')
  await page.selectOption('dialog .fieldsrow select:last-of-type >> nth=1', 'inconclusive')
  await submit()
  await page.waitForSelector('.inconclusive')
  console.log('OK · entrada, ecuación, tabla y resultado inconcluso')
  const detail = page.url().split('/findings')[0]
  const populate = async (fields) => {
    for (const [key, value] of Object.entries(fields))
      await page.fill('dialog [name="' + key + '"]', value)
  }
  const saveEvidence = async () => {
    await button('Guardar')
    await page.waitForSelector('dialog', { state: 'detached' })
  }
  await click('.es-links a[href^="#/sources"]')
  await button('Nueva fuente')
  await page.check('dialog input[type=checkbox]')
  await populate({
    name: title,
    sourceVersion: 'Serie A',
    locator: 'sample.csv · 5',
    method: 'Serie de prueba',
    nominal: '5',
    tick: '4999',
    step: '0,00100',
    stride: '8',
    tolerance: '0,01',
    unit: 's',
  })
  await page.getByText('4,99900 s').waitFor()
  await saveEvidence()
  const item = page.locator('.ev-item').filter({ hasText: title })
  await item.getByRole('button', { name: 'Vincular a estudio' }).click()
  await saveEvidence()
  await item.locator('.ev-links a').click()
  await click('.es-links a[href^="#/umf"]')
  await button('Evaluar pronóstico')
  await populate({ umfVersion: 'Test 1', claim: 'Prueba retrospectiva', reason: 'Sin reserva' })
  await saveEvidence()
  await page.locator('.ev-assessment p').filter({ hasText: 'Sin reserva' }).waitFor()
  await button('Nueva evaluación')
  await page.selectOption('dialog [name=result]', 'inconclusive')
  await populate({
    origin: 'Inicio',
    horizon: '20 s',
    metric: 'Error absoluto',
    baseline: 'Tendencia',
    holdout: 'Serie B',
    reason: 'Muestra insuficiente',
  })
  await saveEvidence()
  await page.getByText('Evaluaciones anteriores', { exact: false }).click()
  await page.locator('.ev-assessment p').filter({ hasText: 'Sin reserva' }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await button('Deutsch')
  await page.getByRole('heading', { name: 'UMF-Prognosebericht' }).waitFor()
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await button('Español')
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(detail)
  console.log('OK · premisas, tiempos efectivos, fuentes compartidas y revisión UMF')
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
  await button('English')
  await page.locator('html[lang=en]').waitFor()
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
  console.log('OK · vista móvil e inglés')
  await button('Deutsch')
  await page.getByRole('heading', { name: 'Übersicht' }).waitFor()
  await page.reload()
  await page.locator('html[lang=de]').waitFor()
  await page.getByRole('heading', { name: 'Übersicht' }).waitFor()
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await button('Neuer Eintrag')
  const draft = 'Zeit t = 12,5'
  await fill(title, draft)
  await page.locator('dialog').getByRole('button', { name: 'Español' }).click()
  await page.getByRole('heading', { name: 'Nueva entrada' }).waitFor()
  assert.equal(await page.inputValue('dialog input[data-start]'), title)
  assert.equal(await page.inputValue('dialog textarea'), draft)
  await page.locator('dialog').getByRole('button', { name: 'Deutsch' }).click()
  await button('Abbrechen')
  await button('Änderungen verwerfen')
  await button('Menü')
  await button('Exportieren')
  await page.getByRole('heading', { name: 'Vollständige Sicherung · ZIP' }).waitFor()
  assert.ok(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
  const markdown = await file('dialog .option:last-of-type')
  assert.ok(markdown.includes('## Dateien'))
  assert.ok(markdown.includes('UMF-Prognosebericht'))
  assert.ok(markdown.includes('Quellenkatalog'))
  assert.ok(markdown.includes('Muestra insuficiente'))
  assert.ok(markdown.includes('Nicht eindeutig'))
  assert.ok(markdown.includes('No encontramos evidencia suficiente.'))
  await button('Schließen')
  await button('Español')
  await page.getByRole('heading', { name: 'Vista general' }).waitFor()
  assert.deepEqual(failures, [])
  console.log('OK · alemán, persistencia, borrador y exportación sin traducir los datos')

  await page.setViewportSize({ width: 1280, height: 900 })
  const pendingLink = page.locator('.mainnav a[href="#/pending"]')
  const pendingCount = async () => Number(await pendingLink.locator('span').textContent())
  const otherTitle = title + ' · control'
  const otherIdea = page.locator('.idea-row').filter({ hasText: otherTitle })
  await pendingLink.click()
  await page.getByRole('heading', { name: 'Ideas pendientes' }).waitFor()
  assert.match(await pendingLink.textContent(), /^Ideas/)
  assert.equal(await page.locator('.breadcrumb b').textContent(), 'Ideas')
  const filter = page.locator('.idea-filters input')
  await filter.fill('ejemplo')
  const oldUrl = page.url()
  await button('DOFT.space')
  const sites = page.locator('dialog .site-links a')
  assert.equal(await sites.count(), 8)
  for (const link of await sites.all()) {
    assert.equal(new URL(await link.getAttribute('href')).origin, 'https://doft.space')
    assert.equal(await link.getAttribute('target'), '_blank')
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
  }
  // Exercise a real new tab without contacting the public site during tests.
  const external = 'https://doft.space/**'
  await page
    .context()
    .route(external, (route) => route.fulfill({ contentType: 'text/html', body: '<title>Test</title>' }))
  const [siteTab] = await Promise.all([
    page.context().waitForEvent('page', { timeout: 6000 }),
    sites.filter({ hasText: 'Visor' }).click(),
  ])
  await siteTab.waitForURL('https://doft.space/lab/caldo3d/', { timeout: 6000 })
  assert.ok(await siteTab.evaluate(() => window.opener === null && document.referrer === ''))
  await siteTab.close()
  await page.context().unroute(external)
  await page.waitForSelector('dialog', { state: 'detached' })
  assert.equal(page.url(), oldUrl)
  assert.equal(await filter.inputValue(), 'ejemplo')
  await filter.fill('')
  console.log('OK · Ideas y referencias públicas en otra pestaña sin perder el filtro')
  await button('Nueva idea')
  await fill(otherTitle, '¿Se registra el control sintético?')
  await submit()
  await page.getByRole('heading', { name: otherTitle }).waitFor()
  const prior = await pendingCount()
  const ideaTitle = title + ' · idea'
  const idea = page.locator('.idea-row').filter({ hasText: ideaTitle })
  const approval = page.getByRole('button', { name: 'Aprobar versión', exact: true })
  await pendingLink.click()
  await button('Nueva idea')
  const status = page.locator('dialog .fieldsrow select')
  assert.equal(await status.inputValue(), 'idea')
  assert.ok(await status.isDisabled())
  await fill(ideaTitle, '¿Se repite el pulso de prueba?')
  await page.fill('dialog input[list="topics"]', 'Reloj sintético')
  await submit()
  await page.getByRole('heading', { name: ideaTitle }).waitFor()
  assert.equal(await approval.count(), 0)
  assert.equal(await pendingCount(), prior + 1)
  await button('Nueva entrada')
  await fill('Nota de prueba', 'Conservar la pregunta para medirla después.')
  await submit()
  await page.locator('.entry').filter({ hasText: 'Nota de prueba' }).waitFor()
  await pendingLink.click()
  await page.getByRole('heading', { name: 'Ideas pendientes' }).waitFor()
  await page.fill('.idea-filters input', 'reloj sintetico')
  await idea.getByText('Reloj sintético').waitFor()
  assert.equal(await pendingCount(), prior + 1)
  await page.fill('.idea-filters input', '')
  await button('Ordenar prioridades')
  await button('Marcar como foco · ' + ideaTitle)
  await button('Cancelar')
  assert.deepEqual(
    (await (await page.request.get('http://127.0.0.1:8791/api/state')).json()).agenda,
    state.agenda,
  )
  await button('Ordenar prioridades')
  await button('Priorizar · ' + ideaTitle)
  // Pin and unpin each test idea to start ahead of any previous smoke runs.
  for (const name of [ideaTitle, otherTitle]) {
    await button('Marcar como foco · ' + name)
    await button('Quitar foco · ' + name)
  }
  const ranked = page.locator('dialog .plan-item:not(.plan-line) b')
  assert.deepEqual((await ranked.allTextContents()).slice(0, 2), [otherTitle, ideaTitle])
  await button('Subir · ' + ideaTitle)
  assert.deepEqual((await ranked.allTextContents()).slice(0, 2), [ideaTitle, otherTitle])
  await button('Marcar como foco · ' + ideaTitle)
  assert.ok(await page.getByRole('button', { name: 'Subir · ' + otherTitle }).isDisabled())
  const reason = 'Verificar la señal sintética antes del control.'
  await button('Motivo · ' + ideaTitle)
  await page.getByRole('textbox', { name: 'Motivo · ' + ideaTitle }).fill(reason)
  await button('Guardar orden')
  await idea.getByText(reason).waitFor()
  await page.reload()
  await idea.getByText('Foco actual').waitFor()
  assert.equal(await idea.locator('.priority-reason').textContent(), reason)
  assert.equal(await idea.locator('.priority-n').textContent(), '1')
  assert.equal(await otherIdea.locator('.priority-n').textContent(), '2')
  assert.equal(await pendingCount(), prior + 1)
  await click('.mainnav a[href="#/home"]')
  await page.locator('.current-focus').getByText(reason).waitFor()
  assert.equal(await page.locator('.focus-title').textContent(), ideaTitle)
  const row = page.locator('.tree-row').filter({ hasText: ideaTitle })
  await page.locator('.tree-waiting').getByText(ideaTitle, { exact: true }).waitFor()
  await row.click()
  await page.locator('.tree-info a').first().click()
  await button('Iniciar desarrollo')
  await page.locator('.dev-editor input').fill('2020-02-29')
  await button('En desarrollo')
  await page.locator('.dev-pill').waitFor()
  await page.reload()
  await click('.dev-change')
  assert.equal(await page.locator('.dev-editor input').inputValue(), '2020-02-29')
  await button('Volver a En espera y quitar la fecha')
  await button('Iniciar desarrollo')
  await button('En desarrollo')
  await page.locator('.dev-pill').waitFor()
  await click('.mainnav a[href="#/home"]')
  await page.locator('.tree-developing .tree-focus').getByText(ideaTitle, { exact: true }).waitFor()
  await button('Recientes')
  await page.locator('.tree-box .studyrow').first().waitFor()
  await button('Mapa')
  await page.locator('.tree-developing .tree-focus').waitFor()
  await click('.current-focus a[href="#/pending"]')
  await idea.locator('.dev-line').waitFor()
  await idea.locator('a').click()
  console.log('OK · mapa, seguimiento, espera y vuelta al trabajo sin cambiar el foco')
  await button('Nueva entrada')
  await page.selectOption('dialog .fieldsrow select', 'experiment')
  await fill('Ensayo de pulsos', 'Se registraron dos pulsos ficticios.')
  await submit()
  await page.locator('.idea-progress .idea-work').filter({ hasText: 'Experimento' }).waitFor()
  assert.equal(await approval.count(), 0)
  assert.equal(await pendingCount(), prior)
  await pendingLink.click()
  await page.getByRole('heading', { name: 'Ideas pendientes' }).waitFor()
  assert.equal(await idea.count(), 0)
  assert.equal(await otherIdea.locator('.priority-n').textContent(), '1')
  assert.equal(await page.locator('.idea-row .focus-caption').count(), 0)
  console.log('OK · cancelar, ordenar, guardar y conservar el motivo sin heredar el foco al terminar')
  await click('.idea-filters a[href="#/pending/done"]')
  await page.getByRole('heading', { name: 'Ideas realizadas' }).waitFor()
  assert.equal(await page.locator('.breadcrumb b').textContent(), 'Ideas')
  await idea.locator('.idea-work').filter({ hasText: 'Experimento' }).waitFor()
  const archive = new ZipWriter(new Uint8ArrayWriter())
  const code = '# test\nprint(10)\n'
  await archive.add('src/cálculo.py', new TextReader(code))
  await archive.add('docs/a.html', new TextReader('<script>document.title = "unsafe"</script>'))
  await archive.add('datos/test.csv', new TextReader('t,r\n1,0.00000\n2,9.15000'))
  await page.goto(detail + '/files')
  await button('Adjuntar archivo')
  const syntheticZip = Buffer.from(await archive.close())
  await page.setInputFiles('input[type=file]', {
    name: 'fuentes.zip',
    mimeType: 'application/zip',
    buffer: syntheticZip,
  })
  await submit()
  await page.locator('.repo-file-link').filter({ hasText: 'fuentes.zip' }).first().click()
  await page.locator('.csv tbody').getByText('9.15000').waitFor()
  await page.fill('.csv input', '0.00000')
  assert.equal(await page.locator('.csv tbody tr').count(), 1)
  await page.locator('.repo-groups a').filter({ hasText: 'Código' }).click()
  await page.locator('.repo-source pre').getByText('print(10)').waitFor()
  await page.reload()
  await page.locator('.repo-source pre').getByText('print(10)').waitFor()
  assert.equal(await file('.repo-preview .secondary'), code)
  await page.fill('.repo-index input', 'a.html')
  await page.locator('.repo-files a').filter({ hasText: 'a.html' }).click()
  await page
    .locator('.repo-source pre')
    .getByText(/<script>/)
    .waitFor()
  assert.notEqual(await page.title(), 'unsafe')
  await page.setViewportSize({ width: 360, height: 760 })
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1280, height: 900 })
  console.log('OK · repositorio, ZIP, CSV exacto, código, enlace, descarga y HTML inerte')
  await page.goto('http://127.0.0.1:8791/#/sources/' + id)
  const [studyZip] = await Promise.all([page.waitForEvent('download'), click('.ev-package a')])
  assert.equal(studyZip.suggestedFilename(), 'fuentes.zip')
  assert.deepEqual(await readFile(await studyZip.path()), syntheticZip)
  assert.match(await file('.ev-csv'), /4\.99900,-0\.00100/)
  const after = await (await page.request.get('http://127.0.0.1:8791/api/state')).json()
  const ideaId = after.studies.find((s) => s.title === ideaTitle).id
  assert.ok(!after.approvals.some((a) => a.studyId === ideaId))
  const experiment = after.entries.find((e) => e.studyId === ideaId && e.kind === 'experiment')
  const note = after.entries.find((e) => e.studyId === ideaId && e.kind === 'note')
  await page.route('**/api/labels', (r) =>
    r.fulfill({
      json: [
        {
          field: 'title',
          original: experiment.title,
          de: 'Versuch zur Lichtmessung',
          en: 'Light measurement test',
        },
        { field: 'title', original: ideaTitle, de: 'Lichtmessung' },
        { field: 'stations', original: JSON.stringify(['entry', experiment.id]), codes: ['E10'] },
        {
          field: 'stations',
          original: JSON.stringify([
            'study',
            ideaId,
            after.studies.find((s) => s.id === ideaId).revision + 1,
          ]),
          codes: ['E1'],
        },
      ],
    }),
  )
  await page.route('**/api/state', (route) => {
    const mock = structuredClone(after)
    const sample = mock.sources.find((s) => s.name === title)
    const link = mock.sourceLinks.find((l) => l.sourceId === sample.id && l.studyId === id)
    for (let i = 1; i < 12; i++) {
      const sourceId = 'sample-' + i
      mock.sources.push({
        ...sample,
        id: sourceId,
        name: title + ' - ' + i,
        nominal: i === 11 ? '4' : '5',
      })
      mock.sourceLinks.push({ ...link, sourceId })
    }
    const study = mock.studies.find((s) => s.id === ideaId)
    mock.entries.push({ ...note, id: 'orphan', studyId: 'missing', title: 'Nota sin estudio' })
    mock.history.push({ ...study, status: 'active' })
    study.revision++
    mock.entries.find((e) => e.id === experiment.id).body =
      '<!-- lang:es -->\n[Ensayo de prueba](#/journal/' + note.id + ')\n<!-- lang:de -->\nTestversuch'
    return route.fulfill({ json: mock })
  })
  await page.reload()
  await page.locator('.ev-inspect').first().click()
  await page.locator('dialog details[open]').waitFor()
  assert.match(await file('dialog footer .primary'), /4\.99900,-0\.00100/)
  await button('Cerrar')
  assert.equal((await file('.ev-count .link')).trim().split('\n').length, 12)
  assert.equal((await file('.ev-csv')).trim().split('\n').length, 13)
  await page.fill('.ev-query', title + ' - 11')
  assert.equal((await file('.ev-csv')).trim().split('\n').length, 2)
  await page.goto('http://127.0.0.1:8791/#/sources')
  await page.locator('.ev-package a').waitFor()
  await page.fill('.ev-query', 'no-such-source')
  await page.locator('.ev-downloads').waitFor({ state: 'detached' })
  console.log('OK · detalle de fuente, CSV por registro, corte, búsqueda y catálogo, y ZIP del estudio')
  await pendingLink.click()
  await idea.waitFor()
  assert.equal(await pendingCount(), prior + 1)
  await page.goto('http://127.0.0.1:8791/#/journal/' + experiment.id)
  await page.getByRole('link', { name: 'Ensayo de prueba' }).waitFor()
  await page.locator('.standalone-entry .station-code').filter({ hasText: 'E10' }).waitFor()
  await button('Deutsch')
  await page.locator('.standalone-entry .prose').getByText('Testversuch').waitFor()
  assert.match(await page.locator('.standalone-entry .station-code').innerText(), /E10 · Energiebilanz/)
  const head = page.locator('.standalone-entry .posttitle')
  assert.equal(await head.textContent(), 'Versuch zur Lichtmessung')
  await page.locator('.standalone-entry a').filter({ hasText: 'Lichtmessung' }).first().waitFor()
  await button('English')
  assert.equal(await head.textContent(), 'Light measurement test')
  await page.getByText('Text available in Español · Deutsch').waitFor()
  assert.equal(await page.locator('.standalone-entry .prose').getAttribute('lang'), 'es')
  await button('Deutsch')
  assert.equal(await page.getByRole('link', { name: 'Ensayo de prueba' }).count(), 0)
  await button('Español')
  await page.getByRole('link', { name: 'Ensayo de prueba' }).click()
  await page.locator('.standalone-entry .posttitle').filter({ hasText: 'Nota de prueba' }).waitFor()
  assert.deepEqual(failures, [])
  console.log('OK · entradas bilingües, enlaces directos y experimentos anteriores a la idea')
  console.log('OK · la nota mantiene la idea pendiente y el experimento la realiza sin aprobaciones')

  await page.goto('http://127.0.0.1:8791/#/journal')
  await button('Buscar')
  await page.fill('dialog input', 'Nota sin estudio')
  await click('dialog .result')
  assert.ok(await page.getByRole('button', { name: 'Estudio no disponible' }).isDisabled())
  assert.equal(await page.locator('dialog a[href^="#/study/"]').count(), 0)
  await button('Cerrar')
  const noteRow = page.locator('.entry').filter({ hasText: note.title })
  await noteRow.click()
  await button('Ver estudio')
  await page.waitForURL('**/#/study/' + ideaId)
  const studyHeading = page.getByRole('heading', { name: ideaTitle, exact: true })
  await studyHeading.waitFor()

  // The study's default journal already has the destination URL. Only explicit navigation scrolls.
  await page.setViewportSize({ width: 390, height: 500 })
  await noteRow.click()
  const offset = await page.evaluate(() => scrollY)
  assert.ok(offset > 0)
  await page.keyboard.press('Escape')
  await page.waitForSelector('dialog', { state: 'detached' })
  assert.equal(await page.evaluate(() => scrollY), offset)
  for (const target of [
    page.getByRole('button', { name: 'Ver estudio' }),
    page.locator('dialog').getByRole('link', { name: ideaTitle }),
  ]) {
    await noteRow.click()
    assert.ok((await page.evaluate(() => scrollY)) > 0)
    await target.click()
    await page.waitForFunction(() => scrollY === 0 && document.activeElement?.tagName === 'H1')
    assert.equal(await page.locator('dialog').count(), 0)
    const bounds = await studyHeading.boundingBox()
    assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 500)
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  console.log('OK · abrir estudio desde la bitácora general y la propia, y nota sin estudio')

  // Discard both synthetic read-only routes before writing to the disposable workspace.
  await page.unroute('**/api/state')
  await page.unroute('**/api/labels')
  const trials = 'http://127.0.0.1:8791/#/study/' + ideaId + '/trials'
  await page.goto(trials)
  await page.reload()
  const legacy = page.locator('.trial-row').filter({ hasText: experiment.title })
  await legacy.waitFor()
  const testTitle = 'Control sintético de pulsos'
  const fields = {
    trialSummary: 'La secuencia prevista quedó descartada.',
    trialLimit: 'Sólo para el primer intervalo.',
    trialSource: 'control.csv',
  }
  await button('Nueva prueba')
  await page.fill('dialog input[data-start]', testTitle)
  await page.selectOption('dialog select[name=trialOutcome]', 'negative')
  await populate(fields)
  await page.fill('dialog textarea#body', 'Se invirtió el orden de los dos pulsos sintéticos.')
  await saveEvidence()
  await page.waitForURL((url) => url.href.startsWith(trials + '/'))
  const trialURL = page.url()
  const trialId = trialURL.slice(trials.length + 1)
  const trial = page.locator('.trial-row').filter({ hasText: testTitle })
  const composer = trial.locator('.discussion-form')
  const post = async (body) => {
    await composer.locator('textarea').fill(body)
    await composer.locator('button[type=submit]').click()
    const row = trial
      .locator('.discussion-post')
      .filter({ has: page.locator('p').filter({ hasText: body }) })
    await row.waitFor()
    return row
  }
  const question = '¿Cuál fue el intervalo de control?'
  const answer = 'El intervalo inicial de la serie sintética.'
  const comment = await post(question)
  const commentId = await comment.getAttribute('data-post-id')
  assert.ok(commentId)
  await comment.locator('.discussion-reply').click()
  await composer.locator('.discussion-quote').getByText(question).waitFor()
  const response = await post(answer)
  const responseId = await response.getAttribute('data-post-id')
  assert.ok(responseId)
  await page.reload()
  await response.locator('.discussion-quote').getByText(question).waitFor()
  assert.equal(await trial.locator('.discussion-post').count(), 2)
  await legacy.locator('.trial-toggle').click()
  await legacy.locator('.discussion-form').waitFor()
  assert.equal(await legacy.locator('.discussion-post').count(), 0)
  await trial.locator('a[href="#/journal/' + trialId + '"]').click()
  await page
    .locator('.standalone-entry .discussion-post[data-post-id="' + responseId + '"]')
    .getByText(answer, { exact: true })
    .waitFor()
  const saved = await (await page.request.get('http://127.0.0.1:8791/api/state')).json()
  const stored = saved.entries.find((e) => e.id === trialId)
  assert.equal(stored.kind, 'experiment')
  assert.equal(stored.studyId, ideaId)
  assert.equal(stored.trialOutcome, 'negative')
  for (const [field, value] of Object.entries(fields)) assert.equal(stored[field], value)
  const thread = saved.discussions.filter((p) => p.entryId === trialId)
  assert.deepEqual(
    thread.map((p) => [p.id, p.parentId, p.body]),
    [
      [commentId, null, question],
      [responseId, commentId, answer],
    ],
  )
  assert.ok(thread.every((p) => p.author === state.user))
  assert.deepEqual(saved.approvals, after.approvals)
  await button('Exportar')
  const [updated] = await Promise.all([page.waitForEvent('download'), zip.click()])
  await checkBackup(
    updated,
    saved,
    data.files.find((f) => f.studyId === id),
    [...Object.values(fields), question, answer],
  )
  await button('Cerrar')
  assert.deepEqual(failures, [])
  console.log('OK · prueba, comentarios y respuestas aisladas, enlace directo, persistencia y ZIP v6')

  await page.goto('http://127.0.0.1:8791/#/home')
  const latestThread = page.locator('.recent-threads a')
  await latestThread.first().waitFor()
  assert.equal(await latestThread.count(), 1)
  await latestThread.first().click()
  await page.locator('.standalone-entry').getByText(answer, { exact: true }).waitFor()
  await page.goto('http://127.0.0.1:8791/#/journal')
  await page.locator('main input[type=search]').fill(answer)
  await page.locator('.entries .entry').filter({ hasText: testTitle }).waitFor()
  assert.equal(await page.locator('.entries .entry').count(), 1)

  // Use an independent synthetic study so the trial and its discussion remain unchanged.
  const closedTitle = title + ' · cierre de control'
  const outcomeField = page.locator('dialog select[name=studyOutcome]')
  const partialBadge = '.study-outcome[data-outcome=partial]'
  await page.goto('http://127.0.0.1:8791/#/studies')
  await page.locator('.heading').getByRole('button', { name: 'Nuevo estudio' }).click()
  await fill(closedTitle, '¿Se registraron los dos intervalos de control?')
  assert.equal(await outcomeField.count(), 0)
  await page.selectOption('dialog select[name=status]', 'closed')
  assert.equal(await outcomeField.inputValue(), '')
  await outcomeField.selectOption('partial')
  await submit()
  await page.getByRole('heading', { name: closedTitle, exact: true }).waitFor()
  await page.reload()
  await page
    .locator('.brief ' + partialBadge)
    .filter({ hasText: 'Parcial' })
    .waitFor()
  await button('Editar')
  assert.equal(await page.locator('dialog select[name=status]').inputValue(), 'closed')
  assert.equal(await outcomeField.inputValue(), 'partial')
  await button('Cancelar')
  await click('.crumbs a[href="#/studies"]')
  const closedRow = page.locator('.studylist .studyrow').filter({ hasText: closedTitle })
  const outcomeFilter = page.locator('.filters select')
  await closedRow.locator(partialBadge).waitFor()
  await outcomeFilter.selectOption('outcome:failed')
  await closedRow.waitFor({ state: 'detached' })
  await outcomeFilter.selectOption('outcome:partial')
  await closedRow.locator(partialBadge).waitFor()
  await page.goto('http://127.0.0.1:8791/#/home')
  await page
    .locator('.tree-closed .tree-row')
    .filter({ hasText: closedTitle })
    .locator(partialBadge)
    .waitFor()
  console.log('OK · balance parcial de un estudio cerrado, persistencia, filtro y mapa')

  await page.route('**/api/glossary', (r) =>
    r.fulfill({
      json: [
        {
          id: 'sample',
          group: 'model',
          es: ['Patrón', 'Serie de referencia'],
          en: ['Pattern', 'Reference series'],
          de: ['Muster', 'Referenzreihe'],
        },
        {
          id: 'interval',
          group: 'measures',
          es: ['Intervalo', 'Dos tiempos'],
          en: ['Interval', 'Two times'],
          de: ['Intervall', 'Zwei Zeiten'],
        },
      ],
    }),
  )
  await page.goto('http://127.0.0.1:8791/#/glossary/sample')
  await page.locator('#term-sample.gl-selected').waitFor()
  const termSearch = page.locator('.gl-page input[type=search]')
  await termSearch.fill('muster')
  assert.equal(await page.locator('.gl-section dt').innerText(), 'Patrón')
  await termSearch.fill('patron')
  await page.locator('#term-sample').waitFor()
  await termSearch.fill('')
  await page.locator('#term-interval a').click()
  await page.locator('#term-interval.gl-selected').waitFor()
  await page.unroute('**/api/glossary')
  await page.goto('http://127.0.0.1:8791/#/home')
  console.log('OK · glosario, búsqueda en varios idiomas y enlace a un término')

  // Present the same restricted snapshot shape as the review endpoint. No editor UI.
  await page.route('**/api/state', (r) =>
    r.fulfill({
      json: {
        reviewer: true,
        local: false,
        collaboration: false,
        user: 'reviewer@example.org',
        studies: [
          {
            id: ideaId,
            title: 'Sample study',
            question: '',
            topic: '',
            author: '',
            createdAt: '',
            updatedAt: '',
            revision: 0,
            status: 'review',
            joint: 0,
          },
        ],
        entries: [stored],
        discussions: thread,
        files: [],
        approvals: [],
        history: [],
        sources: [],
        sourceLinks: [],
        assessments: [],
        agenda: [],
        development: [],
      },
    }),
  )
  await page.goto('http://127.0.0.1:8791/#/journal/' + trialId)
  await page.reload()
  await page.locator('.review-desk .discussion-post').last().waitFor()
  await page.setViewportSize({ width: 320, height: 760 })
  await button('Deutsch')
  await page.getByRole('heading', { name: 'Geteilte Tests' }).waitFor()
  assert.equal(await page.locator('nav, .rail, .approvals, .tabs, [download]').count(), 0)
  assert.equal(await page.locator('.trial-row').count(), 1)
  await trial.locator('.discussion-reply').last().click()
  await composer.locator('textarea').fill('Entwurf')
  await trial.locator('.trial-toggle').click()
  await trial.locator('.trial-toggle').click()
  await button('English')
  assert.equal(await composer.locator('textarea').inputValue(), 'Entwurf')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await page.goto('http://127.0.0.1:8791/#/journal/' + experiment.id)
  await page.getByText('This test is unavailable.').waitFor()
  assert.deepEqual(failures, [])
  console.log('OK · conversaciones recientes, búsqueda y revisión limitada en móvil con borrador')

  await page.unroute('**/api/state')
  const reading = {
    studyId: 'shared',
    revision: 1,
    entries: [
      {
        id: 'article',
        title: 'Test',
        kind: 'finding',
        body: [
          '<!-- lang:es -->',
          '# Prueba',
          '<!-- lang:de -->',
          '# Messung',
          '[Tabelle](#/journal/table) [Intern](#/journal/other) [Liste](#/sources/shared)',
          '[CSV](/api/files/rows) [Privat](/api/files/other) ![Bild](/api/files/missing)',
        ].join('\n\n'),
      },
      { id: 'table', title: 'Details', kind: 'note', body: '# Tabelle\n\nA | B\n--- | ---\n1 | 2' },
    ],
    files: [
      { id: 'package', name: 'results.zip', size: 512 },
      { id: 'rows', name: 'table.csv', size: 10 },
    ],
  }
  const readOnly = {
    user: 'reader@example.org',
    reviewer: true,
    local: false,
    collaboration: false,
    studies: [],
    entries: [],
    discussions: [],
    files: [],
    approvals: [],
    history: [],
    sources: [],
    sourceLinks: [],
    assessments: [],
    agenda: [],
    development: [],
    readings: [reading],
  }
  await page.route('**/api/state', (r) => r.fulfill({ json: readOnly }))
  await page.goto('http://127.0.0.1:8791/#/home')
  await page.reload()
  await page.locator('.reading-nav').waitFor()
  await button('Deutsch')
  const article = page.locator('.reading-article .prose')
  await article.getByRole('heading', { name: 'Messung' }).waitFor()
  assert.deepEqual(
    await article.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
    ['#/journal/table', '/api/files/rows'],
  )
  assert.equal(await article.locator('img').count(), 0)
  assert.equal(await page.locator('.review-tests, .rail, textarea, .approvals, .tabs').count(), 0)
  assert.equal(await page.locator('.reading-zip[download]').getAttribute('href'), '/api/files/package')
  await click('.reading-files summary')
  assert.equal(await page.locator('.reading-files a[download]').count(), 1)
  await article.getByText('Tabelle', { exact: true }).click()
  await page.locator('.reading-nav a[aria-current=page][href="#/journal/table"]').waitFor()
  await article.locator('table').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await page.goto('http://127.0.0.1:8791/#/journal/other')
  await page.getByRole('status').filter({ hasText: 'nicht verfügbar' }).waitFor()
  assert.deepEqual(failures, [])
  console.log('OK · lectura privada, traducciones, descargas permitidas y enlaces fuera de alcance')
} catch (e) {
  await page.screenshot({ path: 'test-results/smoke-error.png' })
  console.error(failures, await page.locator('[role=alert]').allTextContents())
  throw e
} finally {
  await browser.close()
}
