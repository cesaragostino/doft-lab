import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutGrid,
  Folders,
  NotebookText,
  Lightbulb,
  Files,
  HardDriveDownload,
  Settings2,
  ChevronRight,
  Globe2,
  Search,
  PanelLeft,
  X,
  Monitor,
  Lock,
  CheckCircle2,
  Pin,
  Menu,
  RefreshCw,
} from 'lucide-react'
import type { State } from '../shared'
import { type Lab, type Panel, ViewPanel, SearchPanel, Empty } from './components'
import { Editor } from './Form'
import { Overview, Collection, Details, type Page, labels } from './pages'
import { t, language, author, avatar, request, demo } from './data'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './base.css'
import './layout.css'

document.documentElement.lang = language
const menu = {
  home: LayoutGrid,
  studies: Folders,
  journal: NotebookText,
  findings: Lightbulb,
  files: Files,
}
const storeKey = 'lab.pins.' + import.meta.env.MODE
function App() {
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
  const reload = async () => {
    const id = ++loadRef.current
    const result = await request<State>('state')
    if (id === loadRef.current) {
      setData(result)
      setError('')
    }
  }
  useEffect(() => {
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
            <p>{error}</p>
            <button className="secondary" onClick={() => window.location.reload()}>
              {t('Reintentar', 'Retry')}
            </button>
          </>
        ) : (
          t('Abriendo el laboratorio…', 'Opening the lab…')
        )}
      </div>
    )
  const [section, id, tab] = route.replace(/^#\/?/, '').split('/')
  const detail = section === 'study'
  const current: Page = detail ? 'studies' : Object.hasOwn(menu, section) ? (section as Page) : 'home'
  const study = data.studies.find((s) => s.id === id)
  const latest = new Map(data.studies.map((s) => [s.id, s.updatedAt]))
  for (const item of [...data.entries, ...data.files]) {
    if (item.createdAt > (latest.get(item.studyId) ?? '')) latest.set(item.studyId, item.createdAt)
  }
  const studies = [...data.studies].sort((a, b) => latest.get(b.id)!.localeCompare(latest.get(a.id)!))
  const pin = (id: string) => {
    const next = pinned.includes(id) ? pinned.filter((i) => i !== id) : [id, ...pinned]
    setPins(next)
    localStorage.setItem(storeKey, JSON.stringify(next))
    notify(
      pinned.includes(id)
        ? t('Estudio desfijado', 'Study unpinned')
        : t('Estudio fijado en la portada', 'Study pinned to overview'),
    )
  }
  const close = () => setPanel(undefined)
  const go = (to: string) => {
    window.location.hash = to
    openMenu(false)
    close()
  }
  const show = (p: Panel) => {
    openMenu(false)
    setPanel(p)
  }
  const lab = { data, studies, latest, pin, pinned, go, show, notify } satisfies Lab
  const pins = pinned.map((id) => studies.find((s) => s.id === id)).filter((s) => !!s)
  const mode = demo
    ? t('Demo local', 'Local demo')
    : data.local
      ? import.meta.env.MODE === 'restored'
        ? t('Copia local', 'Local copy')
        : t('Local', 'Local')
      : t('Privado', 'Private')
  const counts = {
    home: 0,
    studies: studies.length,
    journal: data.entries.length,
    files: data.files.length,
    findings: data.entries.filter((e) => e.kind === 'finding').length,
  }
  return (
    <div className={'shell' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobile-open' : '')}>
      {mobile && (
        <button
          className="scrim"
          aria-label={t('Cerrar menú', 'Close menu')}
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
            aria-label={t('Cerrar', 'Close')}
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
                  {p !== 'home' && <span>{counts[p]}</span>}
                </a>
              )
            })}
          </nav>
          {!!pins.length && (
            <nav className="pins">
              <div className="eyebrow">
                <Pin size={13} />
                {t('Fijados', 'Pinned')}
              </div>
              {pins.map((s) => (
                <a key={s.id} href={'#/study/' + s.id} onClick={() => openMenu(false)}>
                  <i className={s.status} />
                  <span>{s.title}</span>
                </a>
              ))}
            </nav>
          )}
        </div>
        <div className="railbottom">
          <button onClick={() => show({ mode: 'export' })}>
            <HardDriveDownload />
            {t('Exportar', 'Export')}
          </button>
          <button onClick={() => show({ mode: 'settings' })}>
            <Settings2 />
            {t('Espacio de trabajo', 'Workspace')}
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
            aria-label={t('Alternar menú', 'Toggle sidebar')}
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft />
          </button>
          <button
            className="icon mobileonly"
            aria-label={t('Menú', 'Menu')}
            onClick={() => openMenu(true)}
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            <a href="#/home">{t('Laboratorio', 'Lab')}</a>
            <ChevronRight size={14} />
            <b>{labels[current]}</b>
          </div>
          <button
            className="search"
            onClick={() => show({ mode: 'search' })}
            aria-label={t('Buscar', 'Search')}
          >
            <Search size={16} />
            <span>{t('Buscar en el laboratorio…', 'Search the lab…')}</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className="icon refresh"
            title={t('Actualizar', 'Refresh')}
            onClick={async () => {
              setRefresh(true)
              try {
                await reload()
                notify(t('Datos actualizados', 'Up to date'))
              } catch {
                notify(t('No se pudo actualizar', 'Unable to refresh'))
              } finally {
                setRefresh(false)
              }
            }}
          >
            <RefreshCw className={refresh ? 'spin' : ''} size={16} />
          </button>
          <button
            className="lang"
            title={t('Cambiar a inglés', 'Switch to Spanish')}
            onClick={() => {
              localStorage.setItem('lab.lang', t('en', 'es'))
              window.location.reload()
            }}
          >
            <Globe2 size={16} />
            {language.toUpperCase()}
          </button>
          <button className="badge" onClick={() => show({ mode: 'settings' })}>
            {data.local ? <Monitor size={15} /> : <Lock size={15} />}
            {mode}
          </button>
        </header>
        <main>
          {detail ? (
            study ? (
              <Details key={study.id} lab={lab} study={study} tab={tab} />
            ) : (
              <Empty action={labels.studies} onAction={() => go('/studies')}>
                {t('No se encontró ese estudio.', 'Study not found.')}
              </Empty>
            )
          ) : current === 'home' ? (
            <Overview lab={lab} />
          ) : (
            <Collection lab={lab} key={current} page={current} />
          )}
        </main>
      </div>
      {panel &&
        (panel.mode === 'search' ? (
          <SearchPanel close={close} lab={lab} />
        ) : ['study', 'entry', 'upload', 'approve'].includes(panel.mode) ? (
          <Editor key={panel.mode} lab={lab} close={close} panel={panel} reload={reload} />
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
