import { useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Globe2, Menu, X } from 'lucide-react'
import { Brand, Language, LoadState, useText } from './ui'
import { request } from './api'
import { Home, About } from './Overview'
import { Predict } from './Predict'
import { Compare } from './Compare'
import { Dataset } from './Dataset'
import './style.css'

const pages = {
  '/': ['Home', 'ہوم', Home, ['metadata']],
  '/predict': ['Predict', 'پیش گوئی', Predict, ['metadata', 'samples']],
  '/compare': ['Compare', 'موازنہ', Compare, ['metrics', 'metadata']],
  '/dataset': ['Dataset', 'ڈیٹا', Dataset, ['metadata']],
  '/about': ['About', 'تعارف', About, ['metadata', 'metrics']],
}
const path = location.pathname.replace(/\/+$/, '') || '/'
const current = pages[path]

function Header({ urdu, setUrdu }) {
  const t = useText()
  const [open, setOpen] = useState(false)
  return <header onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
    <div className="wrap head">
      <Brand/>
      <nav id="navigation" className={open ? 'open' : ''} aria-label={t('Main','مرکزی فہرست')}>
        {Object.entries(pages).map(([url, [en, ur]]) =>
          <a href={url} key={url} aria-current={path === url ? 'page' : undefined}>{t(en, ur)}</a>)}
      </nav>
      <div className="utilities">
        <button className="language" type="button" onClick={() => setUrdu(!urdu)}
          aria-label={t('Switch to Urdu', 'انگریزی میں دیکھیں')}>
          <Globe2 size={18}/><span lang={urdu ? 'en' : 'ur'}>{t('اردو', 'English')}</span>
        </button>
        <button className="menu" aria-expanded={open} aria-controls="navigation"
          aria-label={t('Toggle menu','فہرست کھولیں یا بند کریں')} onClick={() => setOpen(!open)}>
          {open ? <X/> : <Menu/>}
        </button>
      </div>
    </div>
  </header>
}

function Content() {
  const t = useText()
  const [state, setState] = useState({})
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!current) return
    let active = true
    const keys = current[3]
    Promise.all(keys.map(key => request(key))).then(values => {
      if (active) setState({ data: Object.fromEntries(keys.map((k, i) => [k, values[i]])) })
    }).catch(() => { if (active) setState({ failed: true }) })
    return () => { active = false }
  }, [retry])
  if (!current) return <div className="wrap page"><h1>404</h1><a href="/">{t('Back home','ہوم پر جائیں')}</a></div>
  const Page = current[2]
  const status = <LoadState failed={state.failed} onRetry={() => { setState({}); setRetry(retry + 1) }}/>
  if (!state.data && path !== '/') return <div className="wrap page">{status}</div>
  return <Page {...state.data} status={status}/>
}

function App() {
  const [urdu, setUrdu] = useState(() => {
    try { return localStorage.getItem('agrivision.lang') === 'ur' }
    catch { return false }
  })
  useLayoutEffect(() => {
    const lang = urdu ? 'ur' : 'en'
    document.documentElement.lang = lang
    document.documentElement.dir = urdu ? 'rtl' : 'ltr'
    document.title = (current?.[urdu ? 1 : 0] || '404') + ' · AgriVision AI'
    try { localStorage.setItem('agrivision.lang', lang) }
    catch { /* The toggle still works on this page when storage is blocked. */ }
  }, [urdu])
  return <Language.Provider value={urdu}>
    <a href="#main" className="skip">{urdu ? 'اصل مواد پر جائیں' : 'Skip to content'}</a>
    <Header urdu={urdu} setUrdu={setUrdu}/>
    <main id="main"><Content/></main>
    <footer><div className="wrap footer">
      <Brand/><span>{urdu ? 'خشک لوبیا کی درجہ بندی' : 'Dry bean classification'}</span>
      <a href="/about#sources">{urdu ? 'ذرائع' : 'Sources'}</a>
    </div></footer>
  </Language.Provider>
}

createRoot(document.getElementById('root')).render(<App/>)
