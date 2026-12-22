const TZ = 'Europe/Amsterdam'
const pad = n => String(n).padStart(2, '0')

// Datum (YYYY-MM-DD) en tijd (HH:MM) in Nederlandse tijd voor een moment.
export function localParts(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(iso)).map(x => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}

// Nederlandse datum + tijd -> ISO (UTC), ook rond zomer-/wintertijd.
export function toIso(date, time) {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, h, min)
  const offsetAt = t => {
    const p = localParts(new Date(t).toISOString())
    const [ly, lm, ld] = p.date.split('-').map(Number)
    const [lh, lmin] = p.time.split(':').map(Number)
    return Date.UTC(ly, lm - 1, ld, lh, lmin) - t
  }
  let t = guess - offsetAt(guess)
  t = guess - offsetAt(t)
  return new Date(t).toISOString()
}

export function addDays(date, n) {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// Maandag van de week waarin `date` valt.
export function weekStart(date) {
  const day = new Date(date + 'T12:00:00Z').getUTCDay() || 7
  return addDays(date, 1 - day)
}

export function todayLocal() {
  return localParts(new Date().toISOString()).date
}

export const DAY_NAMES = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag']

export function formatDay(date) {
  return new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'))
}

export function formatVisitTime(v) {
  const s = localParts(v.starts_at)
  const e = localParts(v.ends_at)
  return `${s.time}–${e.time}${e.date !== s.date ? ` (${formatDay(e.date)})` : ''}`
}

export function weekNumber(date) {
  const d = new Date(date + 'T12:00:00Z')
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7)
}

export { pad }
