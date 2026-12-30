import { Suspense, lazy, useEffect, useState, useRef, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Database,
  BookOpenText,
  ClipboardList,
  ListTodo,
  LayoutGrid,
  Folders,
  NotebookText,
  Lightbulb,
  Files,
  Globe,
  HardDriveDownload,
  Settings2,
  ChevronRight,
  Search,
  PanelLeft,
  FolderGit2,
  X,
  Monitor,
  Lock,
  CheckCircle2,
  Pin,
  Menu,
  RefreshCw,
} from 'lucide-react'
import { indexLabels } from '../record-labels'
import type { State } from '../shared'
import {
  type Lab,
  type Panel,
  EntryArticle,
  ViewPanel,
  SearchPanel,
  Empty,
  LanguagePicker,
} from './components'
import { ideaHistory } from './priorityOrder'
import { studyProgress } from './studyTree'
import { useToday } from './Development'
import { useBrowserState } from './StudyBrowser'
import { EvidencePage } from './Evidence'
import { ReviewDesk } from './Trials'
import { Editor } from './Form'
import { Overview, Collection, Details, PendingIdeas, type Page, labels } from './pages'
import {
  t,
  language,
  changeLanguage,
  subscribeLanguage,
  errorMessage,
  author,
  avatar,
  request,
  demo,
} from './data'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './base.css'
import './layout.css'
import './language.css'
import './pending.css'
import './trials.css'

document.documentElement.lang = language
const Glossary = lazy(() => import('./Glossary'))
const Repository = lazy(() => import('./Repository'))
const menu = {
  home: LayoutGrid,
  studies: Folders,
  pending: ListTodo,
  journal: NotebookText,
  findings: Lightbulb,
  sources: Database,
  umf: ClipboardList,
  repo: FolderGit2,
  files: Files,
  glossary: BookOpenText,
}
const storeKey = 'lab.pins.' + import.meta.env.MODE
function App() {
  useSyncExternalStore(subscribeLanguage, () => language)
  const [catalog, setCatalog] = useState(() => indexLabels([]))
  const [data, setData] = useState<State>()
  const [panel, setPanel] = useState<Panel>()
  const [route, setRoute] = useState(window.location.hash)
  const [notice, notify] = useState('')
  const [error, setError] = useState('')
  const [mobile, openMenu] = useState(false)
  const [collapsed, collapse] = useState(false)
  const [refresh, setRefresh] = useState(false)
  const [pinned, setPins] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem(storeKey) ?? (demo ? '["rings","paths"]' : '[]')),
  )
  const loadRef = useRef(0)
  const today = useToday()
  const browser = useBrowserState()
  const reload = async () => {
    const id = ++loadRef.current
    const result = await request<State>('state')
    if (id === loadRef.current) {
      // Open shared readings in German for a German browser on its first visit.
      if (
        result.readings?.length &&
        !localStorage.getItem('lab.lang') &&
        /^de(-|$)/i.test(navigator.language)
      )
        changeLanguage('de')
      setData(result)
      setError('')
    }
  }
  useEffect(() => {
    // The display catalog is optional. Do not block access to the study on its availability.
    let active = true
    request<unknown>('labels')
      .then((rows) => {
        if (active) setCatalog(() => indexLabels(rows))
      })
      .catch(() => {})
    const route = () => {
      setRoute(window.location.hash)
      openMenu(false)
      setPanel(undefined)
      window.scrollTo(0, 0)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openMenu(false)
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) setPanel({ mode: 'search' })
      }
    }
    window.addEventListener('hashchange', route)
    window.addEventListener('keydown', key)
    reload().catch((e) => setError(e.message))
    return () => {
      active = false
      window.removeEventListener('hashchange', route)
      window.removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 3200)
    return () => clearTimeout(timer)
  }, [notice])
  if (!data)
    return (
      <div className="loading">
        <img width={44} src="/mark.svg" alt="DOFT Lab" />
        {error ? (
          <>
            <p>{errorMessage(error)}</p>
            <LanguagePicker />
            <button className="secondary" onClick={() => window.location.reload()}>
              {t('Reintentar', 'Retry', 'Erneut versuchen')}
            </button>
          </>
        ) : (
          t('Abriendo el laboratorio…', 'Opening the lab…', 'Labor wird geöffnet…')
        )}
      </div>
    )
  const [section, id, tab, item] = route.replace(/^#\/?/, '').split('/')
  const reading = section === 'journal' && id ? data.entries.find((e) => e.id === id) : undefined
  const detail = section === 'study'
  const current: Page = detail ? 'studies' : Object.hasOwn(menu, section) ? (section as Page) : 'home'
  const study = data.studies.find((s) => s.id === id)
  const latest = new Map(data.studies.map((s) => [s.id, s.updatedAt]))
  for (const item of [...data.entries, ...data.files]) {
    if (item.createdAt > (latest.get(item.studyId) ?? '')) latest.set(item.studyId, item.createdAt)
  }
  const byEntry = new Map(data.entries.map((e) => [e.id, e.studyId]))
  for (const post of data.discussions ?? []) {
    const studyId = byEntry.get(post.entryId)
    if (studyId && post.createdAt > (latest.get(studyId) ?? '')) latest.set(studyId, post.createdAt)
  }
  const studies = [...data.studies].sort((a, b) => latest.get(b.id)!.localeCompare(latest.get(a.id)!))
  const pin = (id: string) => {
    const next = pinned.includes(id) ? pinned.filter((i) => i !== id) : [id, ...pinned]
    setPins(next)
    localStorage.setItem(storeKey, JSON.stringify(next))
    notify(
      pinned.includes(id)
        ? t('Estudio desfijado', 'Study unpinned', 'Studie nicht mehr angeheftet')
        : t(
            'Estudio fijado en la portada',
            'Study pinned to overview',
            'Studie auf der Übersicht angeheftet',
          ),
    )
  }
  const close = () => setPanel(undefined)
  const go = (to: string) => {
    openMenu(false)
    close()
    const fromReader = panel?.mode === 'read' || panel?.mode === 'search'
    if (fromReader && window.location.hash === '#' + to) {
      // Reopening the current page skips hashchange. Wait for the dialog to release focus.
      requestAnimationFrame(() => {
        document.getElementById('study-title')?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
      })
    } else {
      window.location.hash = to
    }
  }
  const show = (p: Panel) => {
    openMenu(false)
    setPanel(p)
  }
  const ideas = ideaHistory(data)
  const lab = {
    reload,
    today,
    progress: studyProgress(data, ideas),
    data,
    studies,
    latest,
    pin,
    pinned,
    go,
    show,
    notify,
    ...catalog(language),
  } satisfies Lab
  const glossary = (
    <Suspense fallback={<small>{labels.glossary}…</small>}>
      <Glossary focus={id} />
    </Suspense>
  )
  if (data.reviewer && current === 'glossary')
    return (
      <div className="review-desk">
        <header>
          <a className="link" href="#/home">
            {t('Volver a DOFT Lab', 'Back to DOFT Lab', 'Zurück zu DOFT Lab')}
          </a>
          <LanguagePicker />
        </header>
        <main>{glossary}</main>
      </div>
    )
  if (data.reviewer)
    return (
      <ReviewDesk
        lab={lab}
        showTests={section === 'trials' || tab === 'trials'}
        item={section === 'journal' ? id : tab === 'trials' ? item : undefined}
      />
    )
  const pins = pinned.map((id) => studies.find((s) => s.id === id)).filter((s) => !!s)
  const mode = demo
    ? t('Demo local', 'Local demo', 'Lokale Demo')
    : data.local
      ? import.meta.env.MODE === 'restored'
        ? t('Copia local', 'Local copy', 'Lokale Kopie')
        : t('Local', 'Local', 'Lokal')
      : t('Privado', 'Private', 'Privat')
  const counts = {
    pending: ideas.pendingCount,
    home: 0,
    glossary: 0,
    studies: studies.length,
    journal: data.entries.length,
    sources: data.sources.length,
    umf: new Set(data.assessments.map((a) => a.entryId)).size,
    repo: new Set(data.files.map((f) => f.studyId)).size,
    files: data.files.length,
    findings: data.entries.filter((e) => e.kind === 'finding').length,
  }
  return (
    <div className={'shell' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobile-open' : '')}>
      {mobile && (
        <button
          className="scrim"
          aria-label={t('Cerrar menú', 'Close menu', 'Menü schließen')}
          onClick={() => openMenu(false)}
        />
      )}
      <aside className="rail">
        <div className="brandrow">
          <a href="#/home" onClick={() => openMenu(false)} className="brand">
            <img src="/mark.svg" alt="" />
            DOFT <span>Lab</span>
          </a>
          <button
            className="icon mobileonly"
            aria-label={t('Cerrar', 'Close', 'Schließen')}
            onClick={() => openMenu(false)}
          >
            <X />
          </button>
        </div>
        <div className="railscroll">
          <nav className="mainnav">
            {(Object.keys(menu) as Page[]).map((p) => {
              const Icon = menu[p]
              return (
                <a
                  className={current === p ? 'selected' : ''}
                  key={p}
                  href={'#/' + p}
                  onClick={() => openMenu(false)}
                >
                  <Icon />
                  {labels[p]}
                  {p !== 'home' && p !== 'glossary' && <span>{counts[p]}</span>}
                </a>
              )
            })}
          </nav>
          {!!pins.length && (
            <nav className="pins">
              <div className="eyebrow">
                <Pin size={13} />
                {t('Fijados', 'Pinned', 'Angeheftet')}
              </div>
              {pins.map((s) => (
                <a key={s.id} href={'#/study/' + s.id} onClick={() => openMenu(false)}>
                  <i className={s.status} />
                  <span>{lab.label('title', s.title)}</span>
                </a>
              ))}
            </nav>
          )}
        </div>
        <div className="railbottom">
          <button className="site-trigger" aria-haspopup="dialog" onClick={() => show({ mode: 'site' })}>
            <Globe />
            DOFT.space
            <ChevronRight />
          </button>
          <button onClick={() => show({ mode: 'export' })}>
            <HardDriveDownload />
            {t('Exportar', 'Export', 'Exportieren')}
          </button>
          <button onClick={() => show({ mode: 'settings' })}>
            <Settings2 />
            {t('Espacio de trabajo', 'Workspace', 'Arbeitsbereich')}
          </button>
          <button className="identity" onClick={() => show({ mode: 'settings' })}>
            <span className="avatar">{avatar(data.user)}</span>
            <span className="flexible">
              <b>{author(data.user)}</b>
              <small>{mode}</small>
            </span>
            <ChevronRight />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button
            className="icon desktop"
            aria-label={t('Alternar menú', 'Toggle sidebar', 'Seitenleiste ein- oder ausblenden')}
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft />
          </button>
          <button
            className="icon mobileonly"
            aria-label={t('Menú', 'Menu', 'Menü')}
            onClick={() => openMenu(true)}
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            <a href="#/home">{t('Laboratorio', 'Lab', 'Labor')}</a>
            <ChevronRight size={14} />
            <b>{labels[current]}</b>
          </div>
          <button
            className="search"
            onClick={() => show({ mode: 'search' })}
            aria-label={t('Buscar', 'Search', 'Suchen')}
          >
            <Search size={16} />
            <span>{t('Buscar en el laboratorio…', 'Search the lab…', 'Labor durchsuchen…')}</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className="icon refresh"
            title={t('Actualizar', 'Refresh', 'Aktualisieren')}
            onClick={async () => {
              setRefresh(true)
              try {
                await reload()
                notify(t('Datos actualizados', 'Up to date', 'Auf dem neuesten Stand'))
              } catch {
                notify(t('No se pudo actualizar', 'Unable to refresh', 'Aktualisierung fehlgeschlagen'))
              } finally {
                setRefresh(false)
              }
            }}
          >
            <RefreshCw className={refresh ? 'spin' : ''} size={16} />
          </button>
          <LanguagePicker />
          <button
            className="badge"
            title={mode}
            aria-label={mode}
            onClick={() => show({ mode: 'settings' })}
          >
            {data.local ? <Monitor size={15} /> : <Lock size={15} />}
            {mode}
          </button>
        </header>
        <main>
          {current === 'glossary' ? (
            glossary
          ) : reading ? (
            <EntryArticle lab={lab} entry={reading} />
          ) : detail ? (
            study ? (
              <Details
                reload={reload}
                ideas={ideas}
                key={study.id}
                lab={lab}
                study={study}
                tab={tab}
                item={item}
              />
            ) : (
              <Empty action={labels.studies} onAction={() => go('/studies')}>
                {t('No se encontró ese estudio.', 'Study not found.', 'Studie nicht gefunden.')}
              </Empty>
            )
          ) : current === 'home' ? (
            <Overview lab={lab} ideas={ideas} browser={browser} />
          ) : current === 'repo' ? (
            <Suspense
              fallback={
                <small>
                  {t('Abriendo repositorio…', 'Opening repository…', 'Repository wird geöffnet…')}
                </small>
              }
            >
              <Repository lab={lab} studyId={id} source={tab} item={item} />
            </Suspense>
          ) : current === 'pending' ? (
            <PendingIdeas key={id} reload={reload} lab={lab} ideas={ideas} done={id === 'done'} />
          ) : current === 'sources' || current === 'umf' ? (
            <EvidencePage
              key={current + '/' + (id || '')}
              lab={lab}
              reload={reload}
              page={current}
              sourceId={current === 'sources' ? tab : undefined}
              studyId={study?.id}
            />
          ) : (
            <Collection lab={lab} key={current} page={current} />
          )}
        </main>
      </div>
      {panel &&
        (panel.mode === 'search' ? (
          <SearchPanel close={close} lab={lab} />
        ) : ['study', 'entry', 'upload', 'approve'].includes(panel.mode) ? (
          <Editor
            newIdea={current === 'pending' && panel.mode === 'study' && !panel.study}
            key={panel.mode}
            lab={lab}
            close={close}
            panel={panel}
            reload={reload}
          />
        ) : (
          <ViewPanel lab={lab} panel={panel} close={close} />
        ))}
      {notice && (
        <div role="status" className="toast">
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
