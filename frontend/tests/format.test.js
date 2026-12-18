import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { exampleCsv, resultsCsv, pct, formatValue, formatSample, predict, predictBatch } from '../src/api.js'
import { correctionTarget, measurement, measurementProblem } from '../src/features.js'

const data = name => JSON.parse(readFileSync(new URL('../../backend/models/' + name + '.json', import.meta.url)))
const meta = data('metadata')
const samples = data('samples')

test('unconfigured clients stay on the current origin and send only measurements', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/predict')
    assert.deepEqual(options.headers, { 'Content-Type': 'application/json' })
    assert.deepEqual(JSON.parse(options.body), { features: samples[0].features })
    return Response.json({ ok: true })
  })
  assert.deepEqual(await predict(samples[0].features), { ok: true })
})

test('every input has a name and definition in both languages', () => {
  for (const key of meta.features) {
    const en = measurement(key, (english) => english)
    const ur = measurement(key, (_, urdu) => urdu)
    assert.ok(en.name && en.description)
    assert.match(ur.name, /[\u0600-\u06FF]/)
    assert.match(ur.description, /[\u0600-\u06FF]/)
  }
})

test('downloadable CSV uses exact original values, without labels', () => {
  const [header, ...rows] = exampleCsv(meta.features, samples).split('\r\n')
  assert.deepEqual(header.split(','), meta.features)
  assert.equal(rows.length, samples.length)
  rows.forEach((row, index) => {
    assert.deepEqual(row.split(',').map(Number), meta.features.map(f => samples[index].features[f]))
  })
})

test('all 21 CSV rows retain their original numbers, model order and warnings', () => {
  const table = readFileSync(new URL('../../report/results/test_predictions.csv', import.meta.url), 'utf8')
  const [header, ...lines] = table.trim().split(/\r?\n/)
  const columns = header.split(',')
  const byRow = new Map(lines.map(line => {
    const values = line.split(',')
    return [Number(values[columns.indexOf('excel_row')]), values]
  }))
  const keys = data('metrics').ranking
  const results = samples.map((sample, i) => {
    const saved = byRow.get(sample.excel_row)
    // Deliberately vary the object order. The CSV must follow the requested headers.
    const predictions = Object.fromEntries([...keys].reverse().map(k => [k, saved[columns.indexOf(k)]]))
    const warnings = i === 0 ? [{feature: 'Area'}] : []
    return {row: i + 2, predictions, warnings}
  })
  const [head, ...body] = resultsCsv({results}, keys).split('\r\n')
  assert.deepEqual(head.split(','), ['CSV_row', ...keys, 'Out_of_range'])
  assert.equal(body.length, 21)
  body.forEach((line, i) => {
    const fields = line.split(',')
    assert.equal(fields[0], String(i + 2))
    assert.deepEqual(fields.slice(1, -1), keys.map(k => results[i].predictions[k]))
    assert.equal(fields.at(-1), i === 0 ? 'Area' : '')
  })
})

test('format percentages and small shape factors without losing their scale', () => {
  assert.equal(pct(1), '100.00%')
  assert.equal(formatSample(samples[0].features.MajorAxisLength), '405.809')
  assert.ok(Number(formatValue(meta.train_ranges.ShapeFactor2.min)) > 0)
})

test('all 32 displayed limits copy back to the exact training endpoints', () => {
  const limits = Object.values(meta.train_ranges).flatMap(({min, max}) => [min, max])
  assert.equal(limits.length, 32)
  assert.deepEqual(limits.map(v => Number(formatValue(v))), limits)
})

test('a real range warning never shows the input as equal to the limit', () => {
  const { max } = meta.train_ranges.MajorAxisLength
  assert.notEqual(formatValue(726.3735), formatValue(max))
  const { min } = meta.train_ranges.ShapeFactor2
  assert.notEqual(formatValue(0.0005669885), formatValue(min))
})

test('each measurement error has distinct English and Urdu guidance', () => {
  const reasons = ['too_large', 'nonpositive', 'nonfinite', 'nonnumeric', 'missing']
  for (const t of [text => text, (_, urdu) => urdu]) {
    const messages = reasons.map(reason => measurementProblem({reason, fields: ['Area']}, t))
    assert.equal(new Set(messages).size, reasons.length)
    assert.ok(messages.every(message => message.startsWith(t('Area', 'رقبہ'))))
    assert.ok(messages[1].includes(t('greater than zero', 'صفر سے بڑا')))
    assert.equal(measurementProblem({fields: ['Class'], reason: 'missing'}, t), null)
    assert.equal(measurementProblem({fields: ['Area']}, t), null)
  }
})

test('overflow guidance reaches the form in both languages with the CSV row when present', async t => {
  const en = text => text
  const ur = (_, translation) => translation
  const bean = { ...samples[0].features, Area: 1e39 }
  t.mock.method(globalThis, 'fetch', async url => {
    const row = url.endsWith('/predict-batch') ? 2 : undefined
    return Response.json({detail: 'Area is too large.', fields: ['Area'], reason: 'too_large', row},
      {status: 422})
  })
  const csv = new File([exampleCsv(meta.features, [{features: bean}])], 'one.csv')
  for (const batch of [false, true]) {
    await assert.rejects(batch ? predictBatch(csv) : predict(bean), error => {
      assert.equal(error.reason, 'too_large')
      assert.equal(error.row, batch ? 2 : undefined)
      const english = measurementProblem(error, en)
      const urdu = measurementProblem(error, ur)
      assert.match(english, /Area.*too large.*units.*exponent/)
      assert.match(urdu, /رقبہ.*بڑ.*اکائی/)
      assert.equal(english.includes('Row 2'), batch)
      assert.equal(urdu.includes('قطار 2'), batch)
      assert.ok(!urdu.includes('فائل') || batch)
      return true
    })
  }
})

test('manual errors target their input, CSV errors target the file, interruptions target retry', () => {
  const overflow = { status: 422, fields: ['Area'], reason: 'too_large' }
  assert.equal(correctionTarget('manual', { fields: ['Area'], reason: 'nonpositive' }), 'Area')
  assert.equal(correctionTarget('manual', overflow), 'Area')
  assert.equal(correctionTarget('csv', { ...overflow, row: 2 }), 'file')
  assert.equal(correctionTarget('csv', { message: 'file' }), 'file')
  assert.equal(correctionTarget('csv', { status: 413 }), 'file')
  for (const mode of ['sample', 'manual', 'csv']) {
    assert.equal(correctionTarget(mode, null), null)
    assert.equal(correctionTarget(mode, new TypeError('Failed to fetch')), 'retry')
    assert.equal(correctionTarget(mode, { status: 503 }), 'retry')
  }
})

test('an interrupted response needs one explicit retry with the same measurements or file', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(options.body)
    return calls.length % 2 ? new Response('{') : Response.json({ accepted: true })
  })
  const bean = samples[0].features
  const csv = new File([exampleCsv(meta.features, samples)], 'samples.csv')
  for (const submit of [() => predict(bean), () => predictBatch(csv)]) {
    const count = calls.length
    await assert.rejects(submit(), /Empty response/)
    assert.equal(calls.length, count + 1)
    assert.deepEqual(await submit(), { accepted: true })
    assert.equal(calls.length, count + 2)
  }
  assert.equal(calls[0], calls[1])
  assert.deepEqual(JSON.parse(calls[1]).features, bean)
  for (const body of calls.slice(2)) assert.equal(await body.get('file').text(), await csv.text())
})
