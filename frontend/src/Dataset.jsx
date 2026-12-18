import { useState } from 'react'
import { Intro, Choices, useText } from './ui'
import { number, formatValue } from './api'
import { measurement } from './features'

export function BeanSketch({ width = 160 }) {
  const offset = (160 - width) / 2
  return <svg className="sketch" viewBox="0 0 300 232" aria-hidden="true" dir="ltr">
    <g fill="none" stroke="currentColor">
      <path strokeDasharray="4 5" d={`M36 ${52+offset}h224v${width}H36Z`}/>
      <path d={`M36 40v-9m0 5h224m0-5v9M24 ${52+offset}h-9m5 0v${width}m-5 0h9`}/>
    </g>
    <g fill="currentColor" fontSize="16" textAnchor="middle">
      <text x="148" y="25">200 px</text>
      <text transform="translate(14,132) rotate(-90)">{width} px</text>
    </g>
    <g transform={`translate(36,${52+offset}) scale(1,${width/160})`}>
      <path d="M0 76 Q5 -1 105 0 C203 -2 246 60 213 125 Q187 175 113 151 C55 134 57 177 21 145 Q0 125 0 76Z"
        fill={width === 160 ? '#ebb186' : '#b8ce96'} stroke="currentColor" strokeWidth="2"/>
      <path d="M18 65Q34 10 133 17" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".5"/>
      <ellipse cx="108" cy="135" rx="20" ry="5" fill="#fffbec" stroke="currentColor"/>
    </g>
  </svg>
}

export function Dataset({ metadata: meta }) {
  const t = useText()
  const [unique, setUnique] = useState(false)
  const audit = meta.audit
  const counts = unique ? audit.clean_class_counts : audit.class_counts
  const total = unique ? audit.clean_rows : audit.rows
  const sorted = Object.entries(counts).sort((a,b) => b[1]-a[1])
  return <div className="wrap page">
    <Intro kicker={t('UCI Dry Bean dataset','یو سی آئی کا ڈیٹا')} title={t('What does the model see?', 'کمپیوٹر کو ہر دانے کے بارے میں کیا بتایا جاتا ہے؟')}>
      {t('Each row in the UCI Dry Bean dataset describes one bean. The 16 numbers include its length, width, area and perimeter. The Class column gives the correct variety.',
        'ہر قطار ایک دانے کی ہے۔ اس میں لمبائی، چوڑائی، رقبہ اور بیرونی کنارے کی لمبائی جیسی سولہ پیمائشیں ہیں۔ آخری خانے میں دانے کی اصل قسم لکھی ہے۔')}
    </Intro>
    <div className="data-grid">
      <section className="panel">
        <h2>{t('Class distribution','اقسام کی تقسیم')}</h2>
        <Choices label={t('Row selection','قطاریں منتخب کریں')} value={unique} change={setUnique}
          options={[[false, t('Original','اصل ڈیٹا')], [true, t('Duplicates removed','بغیر تکرار')]]}/>
        <div className="bars" aria-live="polite">
          {sorted.map(([name,count]) => <div className="bar-row" key={name}>
            <bdi>{name}</bdi><div className="track"><div style={{width: count / sorted[0][1] * 100 + '%'}}/></div>
            <bdi>{number(count)}</bdi>
          </div>)}
        </div>
        <p className="note">{t(number(total) + ' rows shown. We removed ' + audit.duplicates + ' duplicates before splitting the data.',
          'کل ' + number(total) + ' قطاریں دکھائی گئی ہیں۔ تقسیم سے پہلے ' + audit.duplicates + ' دہرائی گئی قطاریں نکالی گئیں۔')}</p>
      </section>
      <section className="panel tinted">
        <h2>{t('Aspect ratio','لمبائی اور چوڑائی کا تناسب')}</h2>
        <p>{t('Divide length by width. Both beans are equally long, but the narrower bean has a higher ratio.',
          'لمبائی کو چوڑائی سے تقسیم کریں۔ دونوں دانے برابر لمبے ہیں لیکن کم چوڑائی والے دانے کا تناسب زیادہ ہے۔')}</p>
        <div className="sketches">
          {[[160, t('Wider bean','چوڑا دانہ')], [100, t('Narrower bean','پتلا دانہ')]].map(([w, label]) =>
            <div key={w}><BeanSketch width={w}/><strong>{label}</strong>
              <bdi dir="ltr">200 ÷ {w} = {(200/w).toFixed(2)}</bdi></div>)}
        </div>
        <p className="note">{t('Example measurements in pixels. Both drawings use the same scale.',
          'پیمائشیں بطور مثال پکسلز میں ہیں۔ دونوں شکلوں کا پیمانہ ایک ہی ہے۔')}</p>
      </section>
    </div>
    <section className="panel section-block">
      <h2>{t('Measurement guide','پیمائشوں کی رہنمائی')}</h2>
      <p>{t('Use the original CSV headers, including the spelling “AspectRation”. The ranges come from the training set.',
        'سی ایس وی میں کالموں کے اصل نام استعمال کریں۔ حدود تربیتی ڈیٹا سے لی گئی ہیں۔')}</p>
      <div className="table-wrap" tabIndex="0">
        <table className="guide"><thead><tr>
          <th>{t('Measurement','پیمائش')}</th><th>{t('Meaning','مطلب')}</th><th>{t('Training range','تربیتی حد')}</th>
        </tr></thead>
        <tbody>{meta.features.map(key => {
          const field = measurement(key, t)
          const { min, max } = meta.train_ranges[key]
          return <tr key={key}><th scope="row">{field.name}<code>{key}</code></th>
            <td>{field.description}</td><td><bdi dir="ltr">{formatValue(min)} – {formatValue(max)}</bdi></td></tr>
        })}</tbody></table>
      </div>
    </section>
  </div>
}
