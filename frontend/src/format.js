// Datums uit SQLite ("2026-12-21 09:01:51", UTC) en uit Postgres (ISO) netjes tonen.
export function parseDate(value) {
  if (!value) return null
  const text = String(value)
  const date = new Date(text.includes('T') ? text : text.replace(' ', 'T') + 'Z')
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value) {
  const date = parseDate(value)
  return date
    ? date.toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' })
    : ''
}
