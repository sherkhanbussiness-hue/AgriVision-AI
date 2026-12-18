import { useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Globe2, Menu, X } from 'lucide-react'
import { Brand, Language, useText } from './ui'
import project from './project.json'
import { Home, About } from './Overview'
import { Predict } from './Predict'
import { Compare } from './Compare'
import { Dataset } from './Dataset'
import './style.css'

const pages = {
  '/': ['Home', 'ہوم', Home],
  '/predict': ['Predict', 'پیش گوئی', Predict],
  '/compare': ['Compare', 'موازنہ', Compare],
  '/dataset': ['Dataset', 'ڈیٹا', Dataset],
  '/about': ['About', 'تعارف', About],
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
  if (!current) return <div className="wrap page"><h1>404</h1><a href="/">{t('Back home','ہوم پر جائیں')}</a></div>
  const Page = current[2]
  // These API responses only change with the trained experiment. Predictions stay live.
  return <Page {...project}/>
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
