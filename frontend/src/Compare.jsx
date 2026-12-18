import { useState } from 'react'
import { Choices, Intro, Winner, useText } from './ui'
import { number, pct } from './api'

function Matrix({ metrics, meta }) {
  const t = useText()
  const [model, setModel] = useState(metrics.winner)
  const [ratio, setRatio] = useState(false)
  const classes = metrics.classes
  const result = metrics.models[model]
  const matrix = result.confusion_matrix
  const pairs = []
  matrix.forEach((row,i) => row.forEach((count,j) => {
    if (j > i) pairs.push({ a: classes[i], b: classes[j], count: count + matrix[j][i] })
  }))
  const most = pairs.sort((a,b) => b.count - a.count)[0]
  return <section className="panel section-block">
    <div className="panel-head">
      <h2>{t('Confusion matrix', 'درست اور غلط پیش گوئیاں')}</h2>
      <select aria-label={t('Choose a model', 'ماڈل منتخب کریں')} value={model} onChange={e => setModel(e.target.value)}>
        {metrics.ranking.map(k => <option value={k} key={k}>{meta.models[k]}</option>)}
      </select>
    </div>
    <p>{t('Rows are true varieties. Columns are predictions. Each diagonal cell shows correct predictions.',
      'ہر قطار اصل قسم اور ہر کالم پیش گوئی دکھاتا ہے۔ ترچھی لکیر پر درست جوابات ہیں۔')}</p>
    <Choices options={[[false,t('Counts','تعداد')],[true,t('Row %','قطار کا فیصد')]]}
      label={t('Matrix values','جدول کے اعداد')} change={setRatio} value={ratio}/>
    <p className="matrix-help note" id="matrix-help">{t(
      'Swipe sideways or use the left and right arrow keys to see all seven varieties.',
      'ساتوں اقسام دیکھنے کے لیے دائیں یا بائیں سوائپ کریں یا کی بورڈ کے تیر والے بٹن استعمال کریں۔')}</p>
    <div className="table-wrap matrix-scroll" tabIndex="0" dir="ltr" aria-describedby="matrix-help">
      <table className="matrix" aria-label={result.name + ' ' + t('confusion matrix', 'نتائج')}>
        <thead><tr><th dir="auto">{t('True ↓ / Pred. →','اصل ↓ / اندازہ →')}</th>
          {classes.map(c => <th scope="col" key={c}>{c}</th>)}
        </tr></thead>
        <tbody>{matrix.map((row, i) => {
          const total = row.reduce((sum,n) => sum + n, 0)
          return <tr key={classes[i]}><th scope="row">{classes[i]}</th>
            {row.map((count, j) => {
              const fraction = count / total
              const background = i === j ? 'rgba(11,77,57,' + fraction + ')' :
                count ? 'rgba(187,77,40,' + Math.min(.46,.08 + fraction * 3) + ')' : '#f7f7f3'
              return <td key={classes[j]} style={{background, color: i === j && fraction > .6 ? 'white' : '#173c32'}}>
                {ratio ? (fraction * 100).toFixed(1) + '%' : count}</td>
            })}
          </tr>
        })}</tbody>
      </table>
    </div>
    <p className="note" aria-live="polite">{t(
      result.name + ' most often confused ' + most.a + ' and ' + most.b + ', with ' + most.count + ' mistakes across both directions.',
      result.name + ' نے سب سے زیادہ ' + most.a + ' اور ' + most.b + ' کو آپس میں ملایا۔ دونوں طرف کل ' + most.count + ' غلطیاں ہوئیں۔')}</p>
  </section>
}

export function Compare({ metrics, metadata: meta }) {
  const t = useText()
  const [metric, setMetric] = useState('cv_mean')
  const best = metrics.models[metrics.winner]
  const columns = [
    ['cv_mean',t('CV macro F1','تصدیقی میکرو ایف ون')],
    ['accuracy',t('Accuracy','درستگی')],
    ['macro_precision',t('Macro precision','میکرو پریسیژن')],
    ['macro_recall',t('Macro recall','میکرو ریکال')],
    ['macro_f1',t('Test macro F1','ٹیسٹ میکرو ایف ون')],
  ]
  return <div className="wrap page">
    <Intro kicker={t('Compare','موازنہ')} title={t('How the models performed','ماڈلوں کی کارکردگی')}>
      {t('We ranked the models by mean macro F1 across five training folds. Each one then classified the same ' +
        number(meta.split.test_rows) + ' unseen beans.',
        'ماڈلوں کو تربیتی ڈیٹا کے پانچ حصوں میں اوسط میکرو ایف ون کے مطابق ترتیب دیا۔ پھر سب نے ایک ہی ' +
        number(meta.split.test_rows) + ' نئے دانوں کی قسم بتائی۔')}
    </Intro>
    <div className="compare-grid">
      <div className="highlight">
        <Winner/><h2 dir="ltr">{best.name}</h2>
        <p>{metrics.winner === 'svm' ? t('Support Vector Machine','سپورٹ ویکٹر مشین')
          : t('Highest mean validation score','سب سے بہتر اوسط تصدیقی اسکور')}</p>
        <div className="score-pair">
          {['cv_mean','macro_f1'].map(k => <div key={k}>
            <strong dir="ltr">{pct(best[k])}</strong>
            <span>{columns.find(c => c[0] === k)[1]}</span>
          </div>)}
        </div>
      </div>
      <section className="panel">
        <div className="panel-head"><h2>{t('Score comparison','اسکور کا موازنہ')}</h2>
          <select value={metric} onChange={e => setMetric(e.target.value)} aria-label={t('Metric', 'پیمانہ')}>
            {columns.map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="bars scores" aria-live="polite">
          {metrics.ranking.map(key => <div className="bar-row" key={key}>
            <bdi>{metrics.models[key].name}</bdi>
            <div className="track"><div className={key === metrics.winner ? 'best' : ''} style={{width: pct(metrics.models[key][metric])}}/></div>
            <bdi>{pct(metrics.models[key][metric])}</bdi>
          </div>)}
        </div>
      </section>
    </div>
    <section className="panel section-block">
      <h2>{t('Model scores','ماڈلوں کے اسکور')}</h2>
      <p>{t('The CV column shows the mean and standard deviation across folds. All other columns use test predictions.',
        'پہلے کالم میں پانچ حصوں کی اوسط اور معیاری انحراف ہے۔ باقی نتائج ٹیسٹ سیٹ کے ہیں۔')}</p>
      <div className="table-wrap" tabIndex="0"><table>
        <thead><tr><th>{t('Model','ماڈل')}</th>{columns.map(([key,label]) => <th key={key}>{label}</th>)}</tr></thead>
        <tbody>{metrics.ranking.map(key => <tr key={key} className={key === metrics.winner ? 'emphasis' : ''}>
          <th scope="row"><bdi>{metrics.models[key].name}</bdi></th>
          {columns.map(([name]) => <td key={name}><bdi dir="ltr">{pct(metrics.models[key][name])}
            {name === 'cv_mean' && ' ± ' + pct(metrics.models[key].cv_std)}</bdi></td>)}
        </tr>)}</tbody>
      </table></div>
      <p className="note">{t('F1 balances precision and recall. Macro averaging gives each variety equal weight.',
        'ایف ون پریسیژن اور ریکال کے درمیان توازن بتاتا ہے۔ میکرو اوسط میں ہر قسم کا وزن برابر ہے۔')}</p>
    </section>
    <Matrix metrics={metrics} meta={meta}/>
  </div>
}
