// Hulpfuncties voor tijdregistratie.

// Leest een ingetypte duur: "90", "1:30", "1,5", "1.5", "1u30", "1u", "45m", "2 uur".
// Geeft minuten terug, of null als het niet te lezen is.
export function parseDuration(input) {
  const text = String(input ?? '').trim().toLowerCase().replace(/\s+/g, '')
  if (!text) return null
  let m

  if ((m = /^(\d{1,2}):(\d{2})$/.exec(text))) {
    const minutes = Number(m[1]) * 60 + Number(m[2])
    return Number(m[2]) < 60 && minutes > 0 ? minutes : null
  }
  if ((m = /^(\d{1,2})(?:u|uur|h)(\d{1,2})?(?:m|min)?$/.exec(text))) {
    const minutes = Number(m[1]) * 60 + Number(m[2] || 0)
    return Number(m[2] || 0) < 60 && minutes > 0 ? minutes : null
  }
  if ((m = /^(\d+)(?:m|min|minuten)$/.exec(text))) return Number(m[1]) || null
  if ((m = /^(\d+[.,]\d+)(?:u|uur|h)?$/.exec(text))) {
    const minutes = Math.round(Number(m[1].replace(',', '.')) * 60)
    return minutes > 0 ? minutes : null
  }
  if ((m = /^(\d+)$/.exec(text))) return Number(m[1]) || null
  return null
}

export function formatMinutes(total) {
  const minutes = Math.round(total || 0)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m}m`
  return m ? `${h}u ${m}m` : `${h}u`
}

export function decimalHours(minutes) {
  return (Math.round((minutes / 60) * 100) / 100).toFixed(2).replace('.', ',')
}

function pad(n) {
  return String(n).padStart(2, '0')
}

export function isoDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Eerste en laatste dag van een maand (offset 0 = deze maand, -1 = vorige).
export function monthRange(offset = 0, today = new Date()) {
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1)
  const last = new Date(today.getFullYear(), today.getMonth() + offset + 1, 0)
  return { from: isoDate(first), to: isoDate(last) }
}

export function sumBy(entries, keyOf) {
  const map = new Map()
  for (const e of entries) {
    const key = keyOf(e)
    const row = map.get(key) || { label: key, minutes: 0, billable: 0 }
    row.minutes += e.minutes
    if (e.billable) row.billable += e.minutes
    map.set(key, row)
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes)
}

// CSV (puntkomma, UTF-8 met BOM) voor facturatie.
export function timeToCsv(entries, { clientName = () => '', nameOf = () => '' } = {}) {
  const escape = value => {
    const text = String(value ?? '')
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const header = ['Datum', 'Klant', 'Ticket', 'Titel', 'Medewerker', 'Minuten', 'Uren', 'Factureerbaar', 'Omschrijving']
  const rows = entries.map(e => [
    e.work_date,
    e.client_id ? clientName(e.client_id) || '' : '',
    e.ticket_id,
    e.ticket_title || '',
    nameOf(e.user_id) || '',
    e.minutes,
    decimalHours(e.minutes),
    e.billable ? 'ja' : 'nee',
    e.description || ''
  ])
  return '\uFEFF' + [header, ...rows].map(r => r.map(escape).join(';')).join('\r\n') + '\r\n'
}
