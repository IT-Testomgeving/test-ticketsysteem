export const KIND_LABELS = { licentie: 'Licentie', domein: 'Domein', ssl: 'SSL-certificaat', garantie: 'Garantie' }

const dmy = iso => (iso ? iso.split('-').reverse().join('-') : '–')
export { dmy }

// Tekst + kleur voor het aantal dagen tot verlopen.
export function daysBadge(daysLeft, error) {
  if (daysLeft === null || daysLeft === undefined) {
    return error ? { text: 'Probleem', tone: 'bg-red-600 text-white' } : null
  }
  if (daysLeft < 0) return { text: `${-daysLeft} ${daysLeft === -1 ? 'dag' : 'dagen'} verlopen`, tone: 'bg-red-600 text-white' }
  if (daysLeft === 0) return { text: 'Verloopt vandaag', tone: 'bg-red-100 text-red-800' }
  if (daysLeft <= 14) return { text: `Nog ${daysLeft} ${daysLeft === 1 ? 'dag' : 'dagen'}`, tone: 'bg-amber-200 text-amber-900' }
  if (daysLeft <= 30) return { text: `Nog ${daysLeft} dagen`, tone: 'bg-amber-50 text-amber-900' }
  return { text: `Nog ${daysLeft} dagen`, tone: 'bg-slate-100 text-slate-700' }
}

export function daysUntil(isoDate, now = new Date()) {
  if (!isoDate) return null
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(now)
  return Math.round((Date.parse(isoDate.slice(0, 10) + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000)
}

export function sslDate(domain) {
  return domain.ssl_expires_at
    ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(domain.ssl_expires_at))
    : null
}
