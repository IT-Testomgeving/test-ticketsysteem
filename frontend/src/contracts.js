// Gedeelde hulpjes voor contracten (klantpagina, ticket, maandoverzicht).
export const CONTRACT_TYPES = ['Beheercontract', 'Strippenkaart', 'Nacalculatie', 'Overig']
export const PRIORITY_ORDER = ['Kritiek', 'Hoog', 'Normaal', 'Laag']
export const WEEKDAYS = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']

export function todayISO(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(date)
}

export function activeContract(client, date = todayISO()) {
  return (client?.contracts || [])
    .filter(c => c.start_date <= date && (!c.end_date || c.end_date >= date))
    .sort((a, b) => (a.start_date < b.start_date ? 1 : a.start_date > b.start_date ? -1 : b.id - a.id))[0] || null
}

export function contractState(c, date = todayISO()) {
  if (c.start_date > date) return 'Toekomstig'
  if (c.end_date && c.end_date < date) return 'Afgelopen'
  return 'Actief'
}

const pad = n => String(n).padStart(2, '0')
export const minutesToClock = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
export function clockToMinutes(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value || '')
  if (!m) return null
  const total = Number(m[1]) * 60 + Number(m[2])
  return Number(m[1]) <= 24 && Number(m[2]) < 60 && total <= 1440 ? total : null
}

export function describeHours(c) {
  if (!c || c.hours === 'kantoor') return 'Kantoortijden (ma-vr 8:30-17:00)'
  if (c.hours === '24/7') return '24/7'
  const days = (c.work_days || []).map(d => WEEKDAYS[d - 1]).join(', ')
  return `${days} ${minutesToClock(c.work_start)}-${minutesToClock(c.work_end)}${c.holidays_off ? ', feestdagen vrij' : ''}`
}

// Minuten als "4 uur" of "1 uur 30 min".
export function formatMinutes(m) {
  if (m === null || m === undefined) return '–'
  const h = Math.floor(m / 60)
  const rest = m % 60
  if (!h) return `${rest} min`
  return rest ? `${h} uur ${rest} min` : `${h} uur`
}

export const euro = value => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(value)
