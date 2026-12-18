import { useEffect, useState, useRef } from 'react'
import { PencilLine, Bean, FileUp, Download, ArrowRight, CircleCheck, TriangleAlert, ChartNoAxesColumn, Dices } from 'lucide-react'
import { predict, predictBatch, saveCsv, resultsCsv, exampleCsv, formatValue, formatSample } from './api'
import { Intro, Choices, Winner, useText } from './ui'
import { correctionTarget, measurement, measurementProblem } from './features'
import { BeanSketch } from './Dataset'

function Warnings({ items }) {
  const t = useText()
  if (!items.length) return null
  return <div className="notice warning"><TriangleAlert size={19}/>
    <div><strong>{t('Outside the training range', 'تربیتی حد سے باہر')}</strong>
      <p>{t('These values may make the prediction less reliable.', 'ان پیمائشوں کی وجہ سے پیش گوئی کم قابل اعتماد ہو سکتی ہے۔')}</p>
      {items.map(w => {
        const below = w.value < w.min
        return <div key={w.feature}>
          {measurement(w.feature, t).name} <bdi dir="ltr">{formatValue(w.value)}</bdi>{' '}
          {below ? t('is below the minimum of', 'کم از کم حد') : t('is above the maximum of', 'زیادہ سے زیادہ حد')}{' '}
          <bdi dir="ltr">{formatValue(below ? w.min : w.max)}</bdi>
          {t('.', below ? ' سے کم ہے۔' : ' سے زیادہ ہے۔')}
        </div>
      })}
    </div>
  </div>
}

function Result({ meta, result, truth, loading }) {
  const t = useText()
  if (!result || loading) return <div className="panel placeholder">
    {loading ? <span className="spinner"/> : <BeanSketch/>}
    <h2>{loading ? t('Running all five models…','پانچوں ماڈل کام کر رہے ہیں…') : t('Prediction results', 'پیش گوئی کے نتائج')}</h2>
    <p>{t('See the answer from each model and the variety chosen by the cross-validation winner.',
      'ہر ماڈل کا جواب اور کراس ویلیڈیشن میں سب سے بہتر ماڈل کی منتخب کردہ قسم دیکھیں۔')}</p>
  </div>
  const prediction = result.predictions[result.winner]
  const correct = prediction === truth
  const matches = Object.values(result.predictions).filter(p => p === prediction).length
  return <div className="panel result">
    <div className="result-top">
      <p className="eyebrow"><Bean size={19}/>{t('Predicted variety','متوقع قسم')}</p>
      <h2 dir="ltr">{prediction}</h2>
      <p>{meta.models[result.winner]} · {t(matches + ' of 5 models agree', 'پانچ میں سے ' + matches + ' ماڈل متفق ہیں')}</p>
      {truth && <div className={'truth ' + (correct ? '' : 'different')}>
        {correct ? <CircleCheck size={18}/> : <TriangleAlert size={18}/>}
        {correct ? t('Matches the true label','اصل قسم سے مطابقت') : t('Different from the true label','اصل قسم سے مختلف')}
        <bdi>{truth}</bdi>
      </div>}
    </div>
    <div className="model-list">
      {Object.entries(meta.models).map(([key, name]) => <div key={key}>
        <span><bdi>{name}</bdi>{key === result.winner && <Winner/>}</span>
        <bdi>{result.predictions[key]}</bdi>
      </div>)}
    </div>
    <Warnings items={result.warnings}/>
    <a className="link" href="/compare"><ChartNoAxesColumn size={18}/>{t('Compare model scores','ماڈلوں کے نتائج کا موازنہ')}</a>
  </div>
}

function BatchResults({ meta, result }) {
  const t = useText()
  const keys = Object.keys(meta.models)
  return <div className="panel section-block">
    <div className="panel-head">
      <h2>{t('Batch results', 'اجتماعی نتائج')} ({result.count})</h2>
      <button className="link" onClick={() => saveCsv(resultsCsv(result, keys), 'agrivision-results.csv')}>
        <Download size={17}/>{t('Download results','نتائج ڈاؤن لوڈ کریں')}</button>
    </div>
    <p>{t('Row numbers refer to your CSV. The first row contains the headers.',
      'قطار کا نمبر آپ کی فائل کے مطابق ہے۔ پہلی قطار کالموں کے ناموں کی ہے۔')}</p>
    <div className="table-wrap batch-table" tabIndex="0">
      <table><thead><tr>
        <th>{t('Row','قطار')}</th>
        {keys.map(k => <th key={k}>{meta.models[k]} {k === result.winner && <Winner/>}</th>)}
        <th>{t('Outside range','حد سے باہر')}</th>
      </tr></thead><tbody>{result.results.map(row => <tr key={row.row}>
        <th scope="row">{row.row}</th>
        {keys.map(k => <td className={k === result.winner ? 'emphasis' : ''} key={k}>{row.predictions[k]}</td>)}
        <td>{row.warnings.length ? row.warnings.map(w => measurement(w.feature,t).name).join(', ') : '—'}</td>
      </tr>)}</tbody></table>
    </div>
  </div>
}

function Upload({ meta, samples, file, setFile, invalid }) {
  const t = useText()
  return <>
    <label className="upload">
      <FileUp size={34}/>
      <strong>{file?.name || t('Choose a CSV file', 'سی ایس وی فائل منتخب کریں')}</strong>
      <span>{t('Up to ' + meta.limits.rows + ' rows · 1 MiB · UTF-8',
        'زیادہ سے زیادہ ' + meta.limits.rows + ' قطاریں · ۱ میبی بائٹ · UTF-8')}</span>
      <input type="file" name="file" accept=".csv,text/csv" aria-invalid={invalid || undefined}
        aria-describedby={invalid ? 'prediction-error' : undefined} onChange={e => setFile(e.target.files[0])}/>
    </label>
    <p className="note">{t('Include exactly the 16 feature headers. Leave out the Class column. All rows are checked before prediction.',
      'صرف سولہ پیمائشوں کے کالم رکھیں۔ اصل قسم کا کالم شامل نہ کریں۔ پیش گوئی سے پہلے تمام قطاروں کی جانچ ہوگی۔')}</p>
    <button type="button" className="link" onClick={() => saveCsv(exampleCsv(meta.features, samples), 'agrivision-samples.csv')}>
      <Download size={17}/>{t('Download example CSV', 'نمونہ فائل ڈاؤن لوڈ کریں')}
    </button>
  </>
}

function problem(error, t) {
  const guidance = measurementProblem(error, t)
  if (guidance) return guidance
  if (!error.status || error.status >= 500) return t('Unable to get a prediction. Check the connection and try again.',
    'نتیجہ حاصل نہیں ہوا۔ رابطہ چیک کر کے دوبارہ کوشش کریں۔')
  if (error.status === 413) return t(error.message,'فائل کا حجم یا قطاروں کی تعداد مقررہ حد سے زیادہ ہے۔')
  const row = /Row (\d+)(?:\: (\w+))?/.exec(error.message)
  if (row) return t(error.message, 'قطار ' + row[1] + ' میں ' + (row[2] || '') + ' چیک کریں۔ تمام سولہ پیمائشیں مثبت اعداد ہونی چاہئیں۔')
  return t(error.message + (error.fields?.length ? ' ' + error.fields.join(', ') : ''),
    'درست پیمائشیں فراہم کریں۔ فائل میں سولہ کالم، ان کے اصل نام اور کم از کم ایک قطار ہونی چاہیے۔')
}

export function Predict({ metadata: meta, samples }) {
  const t = useText()
  const [mode, setMode] = useState('sample')
  const [index, setIndex] = useState(0)
  const [manual, setManual] = useState({})
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const output = useRef(null)
  const form = useRef(null)
  const target = correctionTarget(mode, error)
  const sample = samples[index]
  const batch = mode === 'csv'
  const isSample = mode === 'sample'
  // Wait until the request has finished and the controls are enabled again.
  useEffect(() => {
    if (loading) return
    if (error) {
      const control = form.current.elements.namedItem(target)
      control.focus({ preventScroll: true })
      control.scrollIntoView({ block: 'center' })
    } else if (result) {
      output.current.focus({ preventScroll: true })
      output.current.scrollIntoView({ block: 'start' })
    }
  }, [loading, error, target, result])
  const options = [
    ['sample', t('Sample', 'نمونہ'), Bean],
    ['manual', t('Manual entry','خود درج کریں'), PencilLine],
    ['csv', t('CSV upload','فائل دیں'), FileUp],
  ]
  function clearResult() {
    setResult(null)
    setError(null)
  }
  function changeSample(i) {
    setIndex(i)
    clearResult()
  }
  async function submit(event) {
    event.preventDefault()
    clearResult()
    if (loading) return
    if (batch && (!file || !/\.csv$/i.test(file.name) || file.size > meta.limits.bytes)) {
      setError({ message: 'file' })
      return
    }
    const values = isSample ? sample.features : Object.fromEntries(meta.features.map(name => [name, Number(manual[name])]))
    if (!batch) {
      const field = meta.features.find(key => !Number.isFinite(values[key]) || values[key] <= 0)
      if (field) {
        setError({ fields: [field], reason: Number.isFinite(values[field]) ? 'nonpositive' : 'nonfinite' })
        return
      }
    }
    setLoading(true)
    try {
      const response = batch ? await predictBatch(file) : await predict(values)
      setResult(response)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }
  const submitRow = <div className="submit-row">
    {target === 'retry' && <p id="prediction-error" role="alert" className="notice error">{problem(error, t)}</p>}
    <button className="button" name="retry" type="submit" disabled={loading || (batch && !file)}
      aria-describedby={target === 'retry' ? 'prediction-error' : undefined}>
      {loading ? t('Predicting…', 'جانچ جاری ہے…') : target === 'retry' ? t('Try again', 'دوبارہ کوشش کریں')
        : batch ? t('Predict batch','فائل کا تجزیہ کریں') : t('Predict variety','قسم معلوم کریں')}
      {loading ? <span className="spinner"/> : <ArrowRight className="forward" size={19}/>}
    </button>
  </div>
  return <div className="wrap page">
    <Intro kicker={t('Predict','پیش گوئی')} title={t('Identify a dry bean', 'لوبیا کی قسم پہچانیں')}>
      {t('Try a real test sample, enter measurements or upload a CSV to get all five predictions.',
        'حقیقی نمونہ منتخب کریں، پیمائشیں درج کریں یا فائل دیں اور پانچوں ماڈلوں کے نتائج دیکھیں۔')}
    </Intro>
    <div className={batch ? '' : 'predict-grid'}>
      <form ref={form} className="panel form-card" onSubmit={submit}>
        <Choices label={t('Input method','اندراج کا طریقہ')} options={options} value={mode} disabled={loading}
          change={next => { if (next !== mode) { setMode(next); clearResult(); setFile(null) } }}/>
        <fieldset disabled={loading}>
          {batch ? <>
            <Upload meta={meta} samples={samples} file={file} invalid={target === 'file'}
              setFile={f => {setFile(f); clearResult()}}/>
            {target === 'file' && <p id="prediction-error" role="alert" className="notice error">
              {error.message === 'file'
                ? t('Choose a .csv file of at most 1 MiB.', 'ایک میبی بائٹ تک کی سی ایس وی فائل دیں۔')
                : problem(error, t)}
            </p>}
          </> : isSample ? <>
              {sample ? <>
                <label htmlFor="sample">{t('Test sample','جانچ کا نمونہ')}</label>
                <div className="sample-select">
                  <select id="sample" value={index} onChange={e => changeSample(Number(e.target.value))}>
                    {samples.map((s,i) => <option key={s.excel_row} value={i}>
                      {s.true_label} · {t('Excel row','قطار')} {s.excel_row}
                    </option>)}
                  </select>
                  <button type="button" className="icon-button" aria-label={t('Random sample','کوئی اور نمونہ')}
                    onClick={() => changeSample((index + 1 + Math.floor(Math.random() * (samples.length - 1))) % samples.length)}>
                    <Dices size={21}/>
                  </button>
                </div>
                {submitRow}
                <div className="panel-head">
                  <h3>{t('Measurements', 'پیمائشیں')}</h3>
                  <button className="link" type="button" onClick={() => {
                    setManual(sample.features)
                    setMode('manual')
                    clearResult()
                  }}><PencilLine size={15}/>{t('Edit values','تبدیلی کریں')}</button>
                </div>
                <dl className="values">{meta.features.map(key => <div key={key}>
                  <dt>{measurement(key,t).name}</dt><dd dir="ltr">{formatSample(sample.features[key])}</dd>
                </div>)}</dl>
                <p className="note">{t('Rounded for display. Prediction uses the original values.',
                  'یہاں اعداد مختصر دکھائے گئے ہیں۔ پیش گوئی میں اصل اعداد استعمال ہوتے ہیں۔')}</p>
              </> : <p>{t('No samples available. Use manual entry.', 'نمونے دستیاب نہیں۔ پیمائشیں خود درج کریں۔')}</p>}
            </> : <>
              <div className="panel-head">
                <h3>{t('16 measurements', 'سولہ پیمائشیں')}</h3>
                <button className="link" type="button" onClick={() => {setManual({}); clearResult()}}>
                  {t('Clear all','سب صاف کریں')}</button>
              </div>
              <div className="manual">{meta.features.map(key => {
                const range = meta.train_ranges[key]
                const invalid = target === key
                return <div key={key}>
                  <label htmlFor={key}>{measurement(key,t).name}</label>
                  <input id={key} type="number" step="any" required min="0" dir="ltr" name={key}
                    autoFocus={key === meta.features[0]} aria-invalid={invalid || undefined}
                    aria-describedby={invalid ? 'prediction-error range-' + key : 'range-' + key}
                    value={manual[key] ?? ''} onChange={e => {
                      setManual({ ...manual, [key]: e.target.value })
                      clearResult()
                    }}/>
                  <span id={'range-' + key} dir="ltr">{formatValue(range.min)} – {formatValue(range.max)}</span>
                  {invalid && <p role="alert" className="field-error" id="prediction-error">{problem(error, t)}</p>}
                </div>
              })}</div>
              <p className="note">{t('Enter positive numbers. The training ranges are a guide.',
                'مثبت اعداد درج کریں۔ تربیتی حدود صرف رہنمائی کے لیے ہیں۔')}</p>
            </>}
        </fieldset>
        {!isSample && submitRow}
      </form>
      <div ref={output} className="output" role="region" tabIndex={-1} aria-live="polite" aria-label={t('Results','نتائج')}>
        {batch ? result && <BatchResults meta={meta} result={result}/>
          : <Result meta={meta} result={result} truth={isSample && sample?.true_label} loading={loading}/>}
      </div>
    </div>
  </div>
}
