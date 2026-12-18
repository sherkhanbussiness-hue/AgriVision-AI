import { Bean, Ruler, Sprout, Network, ChartNoAxesCombined, ArrowUpRight, Leaf } from 'lucide-react'
import { Action, Intro, useText } from './ui'
import { number, pct } from './api'

function Specimen() {
  const t = useText()
  return <div className="specimen">
    <svg viewBox="0 0 950 786" role="img" aria-label={t(
      'Dry beans from the project overview. The guides illustrate how length and width are measured.',
      'خشک لوبیا کے دانے۔ لکیریں ایک دانے کی لمبائی اور چوڑائی دکھاتی ہیں۔')}>
      <image href="/beans.jpeg" x="-260" width="2001" height="786"/>
      <g stroke="white" strokeWidth="3.4" strokeLinecap="round" className="measure">
        <path d="M304 453L611 318 M437 339L503 492" strokeDasharray="7 9"/>
        {[[304,453],[611,318],[437,339],[503,492]].map(([x,y]) =>
          <circle key={x} cx={x} cy={y} r="8" fill="#164a3a"/>)}
        <path d="M611 318L671 259H698 M503 492L536 554H577" fill="none"/>
      </g>
      <g className="photo-label" textAnchor="middle" fill="#163b32">
        <rect x="695" y="221" rx="35" width="160" height="76" fill="#fffcf2"/>
        <text x="775" y={t(269,263)}>{t('Length','لمبائی')}</text>
        <rect x="574" y="516" rx="35" width="154" height="76" fill="#fffcf2"/>
        <text x="651" y={t(564,558)}>{t('Width','چوڑائی')}</text>
      </g>
    </svg>
  </div>
}

export function Home({ metadata, status }) {
  const t = useText()
  const stats = metadata && [
    [Bean, number(metadata.audit.rows), t('Beans in the dataset','ڈیٹا میں دانے')],
    [Ruler, metadata.features.length, t('Measurements per bean','ہر دانے کی پیمائشیں')],
    [Sprout, metadata.classes.length, t('Bean varieties','لوبیا کی اقسام')],
    [Network, Object.keys(metadata.models).length, t('Models compared','ماڈلز کا موازنہ')],
  ]
  return <div className="wrap">
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow"><Leaf size={18}/>{t('Dry bean classification', 'خشک لوبیا کی درجہ بندی')}</p>
        <h1>{t(<>Can a computer tell seven types of <em>dry beans</em> apart?</>,
          <>کیا کمپیوٹر لوبیا کے دانے کی شکل دیکھ کر اس کی <em>قسم</em> پہچان سکتا ہے؟</>)}</h1>
        <p className="lede">{t(
          'Imagine sorting a mixed bag of beans by hand. Two varieties can look so similar that even a careful person may put a bean in the wrong pile.',
          'فرض کریں آپ کو لوبیا کے ملے جلے دانوں کو قسم کے لحاظ سے الگ کرنا ہے۔ کچھ دانے اتنے ملتے جلتے ہیں کہ انہیں الگ کرنے میں وقت بھی لگتا ہے اور غلطی بھی ہو سکتی ہے۔')}</p>
        <div className="actions">
          <Action href="/predict">{t('Try a prediction','پیش گوئی کریں')}</Action>
          <a className="button outline" href="/compare"><ChartNoAxesCombined size={20}/>{t('Compare models','ماڈلز کا موازنہ')}</a>
        </div>
      </div>
      <Specimen/>
    </section>
    {stats ? <div className="stats">{stats.map(([Icon, value, label]) =>
      <div key={label}><Icon size={36} strokeWidth={1.4}/><div>
        <strong>{value}</strong><span>{label}</span>
      </div></div>)}</div> : status}
    <section className="goal">
      <div><p className="eyebrow">{t('Our goal','ہمارا مقصد')}</p>
        <h2>{t('Five ways to identify a bean','ایک دانہ، پانچ ماڈل')}</h2></div>
      <div><p>{t(
        'We will give five models the same measurements. Which model can best identify the variety of a bean it has never seen before?',
        'ہم پانچوں ماڈلوں کو ایک ہی ڈیٹا سے سکھائیں گے۔ پھر نئے دانوں کی پیمائشیں دے کر دیکھیں گے کہ کون سا ماڈل ساتوں اقسام کو سب سے اچھی طرح پہچانتا ہے۔')}</p>
        <a href="/dataset" className="link">{t('Explore the measurements','پیمائشوں کو سمجھیں')}<ArrowUpRight size={18}/></a></div>
    </section>
  </div>
}

export function About({ metadata: meta, metrics }) {
  const t = useText()
  const best = metrics.models[metrics.winner]
  const steps = [
    [t('Prepare the data','ڈیٹا کی تیاری'), t(
      'We removed ' + meta.audit.duplicates + ' duplicate rows before making a stratified 80/20 split. Each group kept about the same mix of varieties.',
      'ہم نے ' + meta.audit.duplicates + ' دہرائی گئی قطاریں نکالیں۔ پھر ۸۰ فیصد ڈیٹا تربیت اور ۲۰ فیصد جانچ کے لیے رکھا۔ دونوں حصوں میں ہر قسم کا تناسب تقریباً برابر رہا۔')],
    [t('Train five models','پانچ ماڈلوں کی تربیت'), t(
      'All models used the same five training folds. KNN, Gaussian Naive Bayes and SVM learned their scaling separately in each fold. The tree and forest used the original units.',
      'ہر ماڈل کو تربیت کے ایک ہی پانچ حصے ملے۔ کے این این، نائیو بیز اور ایس وی ایم کے لیے ہر بار تربیتی حصے سے پیمانہ طے کیا۔ دونوں درخت والے ماڈلوں میں اصل پیمائشیں استعمال ہوئیں۔')],
    [t('Select and test','انتخاب اور جانچ'), t(
      'Macro F1 gives every variety equal weight. ' + best.name + ' ranked first with ' + pct(best.cv_mean) + ' mean validation macro F1. Only after selection did we test all five on ' + number(meta.split.test_rows) + ' held-out beans.',
      'میکرو ایف ون میں ہر قسم کا وزن برابر ہے۔ ' + best.name + ' نے اوسطاً ' + pct(best.cv_mean) + ' کے ساتھ پہلی جگہ حاصل کی۔ اس کے بعد تمام ماڈلوں کو ' + number(meta.split.test_rows) + ' الگ رکھے گئے دانوں پر جانچا۔')],
  ]
  return <div className="wrap page">
    <Intro kicker={t('About the project','منصوبے کا تعارف')} title={t('How AgriVision works','ایگری ویژن کیسے کام کرتا ہے؟')}>
      {t('We use measurements taken from images to identify the variety of a dry bean.',
        'ہم تصویر سے لی گئی پیمائشوں کی مدد سے لوبیا کی قسم پہچانتے ہیں۔')}
    </Intro>
    <div className="about-grid">
      <section>{steps.map(([title, text], i) => <div className="step" key={title}>
        <span dir="ltr">0{i+1}</span><div><h2>{title}</h2><p>{text}</p></div>
      </div>)}</section>
      <aside className="panel tinted"><h2>{t('What to keep in mind','ضروری باتیں')}</h2>
        <p>{t('Enter measurements or a CSV file. The app cannot extract features from a photo. Predictions are limited to seven known varieties.',
          'پیمائشیں یا سی ایس وی فائل دیں۔ ایپ خود تصویر سے پیمائشیں نہیں نکالتی۔ یہ صرف سات معلوم اقسام میں سے انتخاب کرتی ہے۔')}</p>
        <p>{t('Different cameras or growing conditions could change the results. Even when all five models agree, they can be wrong.',
          'مختلف کیمروں یا فصل کے حالات سے نتائج بدل سکتے ہیں۔ پانچوں ماڈل ایک ہی غلط جواب بھی دے سکتے ہیں۔')}</p>
        <p>{t('No account is needed. The app does not save your measurements in a database.',
          'اکاؤنٹ کی ضرورت نہیں ہے۔ ایپ آپ کی پیمائشیں کسی ڈیٹا بیس میں محفوظ نہیں کرتی۔')}</p>
        <Action href="/compare">{t('See the results','نتائج دیکھیں')}</Action>
      </aside>
    </div>
    <section id="sources" className="sources"><h2>{t('Sources','ذرائع')}</h2>
      <a href="https://doi.org/10.24432/C50S4B"><span dir="ltr">UCI Machine Learning Repository · Dry Bean (2020) · CC BY 4.0</span><ArrowUpRight/></a>
      <a href="https://doi.org/10.1016/j.compag.2020.105507"><span dir="ltr">Köklü & Özkan (2020) · Multiclass classification of dry beans using computer vision and machine learning techniques</span><ArrowUpRight/></a>
    </section>
  </div>
}
