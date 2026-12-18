import { createContext, useContext } from 'react'
import { ArrowRight, AlertCircle, Leaf, RefreshCw } from 'lucide-react'

export const Language = createContext(false)
export function useText() {
  const urdu = useContext(Language)
  return (english, translation) => urdu ? translation : english
}

export function Intro({ kicker, title, children }) {
  return <div className="intro">
    <p className="eyebrow"><Leaf size={17} />{kicker}</p>
    <h1>{title}</h1>
    <p className="lede">{children}</p>
  </div>
}

export function Action({ href, children }) {
  return <a className="button" href={href}>{children}<ArrowRight className="forward" size={19}/></a>
}

export function LoadState({ failed, onRetry }) {
  const t = useText()
  return failed
    ? <div className="notice error" role="alert"><AlertCircle size={20} />
      <div>{t('Could not load the project data. Check the API connection.', 'ڈیٹا دستیاب نہیں۔ سرور سے رابطہ چیک کریں۔')}
      <button className="link" onClick={onRetry}><RefreshCw size={16}/>{t('Try again','دوبارہ کوشش کریں')}</button></div>
    </div>
    : <div role="status" className="loading"><span className="spinner"/>{t('Loading project data…', 'ڈیٹا لوڈ ہو رہا ہے…')}</div>
}

export function Choices({ label, options, value, change, disabled }) {
  return <div className="choices" role="group" aria-label={label}>
    {options.map(([key, name, Icon]) => <button type="button" key={key}
      disabled={disabled} aria-pressed={value === key} onClick={() => change(key)}>
      {Icon && <Icon size={17}/>}{name}
    </button>)}
  </div>
}

export function Winner() {
  const t = useText()
  return <span className="winner">{t('CV winner', 'بہترین ماڈل')}</span>
}

export function Brand() {
  return <a href="/" className="brand" dir="ltr">
    <img src="/bean.svg" alt="" width="36" height="40"/>
    <span>AgriVision <i>AI</i></span>
  </a>
}
