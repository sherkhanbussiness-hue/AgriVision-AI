// A separate API origin is public configuration. An empty value uses the site's own origin.
const base = (import.meta.env?.VITE_API_URL || '').trim().replace(/\/+$/, '')

export async function request(path, options = {}) {
  const response = await fetch(base + '/api/' + path, {
    signal: AbortSignal.timeout(45000), ...options,
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(body?.detail || 'Request failed')
    error.status = response.status
    error.fields = body?.fields || []
    error.reason = body?.reason
    error.row = body?.row
    throw error
  }
  if (!body) throw new Error('Empty response')
  return body
}

export function predict(features, model) {
  return request('predict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ features, model }),
  })
}

export function predictBatch(file) {
  const body = new FormData()
  body.append('file', file)
  return request('predict-batch', { method: 'POST', body })
}

export const number = value => value.toLocaleString('en-US')
export const pct = value => (value * 100).toFixed(2) + '%'
// A copied range endpoint must parse back to the exact number the API checks.
export const formatValue = value => String(value)
export const formatSample = value => String(Number(value.toPrecision(7)))

export function exampleCsv(features, samples) {
  const rows = samples.map(s => features.map(name => s.features[name]))
  return [features, ...rows].map(row => row.join(',')).join('\r\n')
}

export function resultsCsv(result, models) {
  const rows = result.results.map(row => [
    row.row, ...models.map(key => row.predictions[key]),
    row.warnings.map(w => w.feature).join(' '),
  ])
  return [['CSV_row', ...models, 'Out_of_range'], ...rows].map(row => row.join(',')).join('\r\n')
}

export function saveCsv(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
