import { parseDate, formatDate } from './format.js'

export const CLOSED_STATUSES = ['Opgelost', 'Gesloten']
export const PAUSE_STATUS = 'Wacht op klant'

export function isOverdue(ticket, now = Date.now()) {
  const due = parseDate(ticket.due_at)
  return Boolean(due) && !CLOSED_STATUSES.includes(ticket.status) && ticket.status !== PAUSE_STATUS && due.getTime() < now
}

export function formatDuration(ms) {
  const minutes = Math.max(1, Math.round(Math.abs(ms) / 60000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} uur`
  return `${Math.round(hours / 24)} dagen`
}

// Tekst en kleur voor het deadline-label van een ticket, of null zonder deadline.
export function slaBadge(ticket, now = Date.now()) {
  const due = parseDate(ticket.due_at)
  if (!due) return null

  if (CLOSED_STATUSES.includes(ticket.status)) {
    const resolved = parseDate(ticket.resolved_at)
    if (!resolved) return null
    return resolved <= due
      ? { text: 'Op tijd opgelost', tone: 'bg-green-100 text-green-800' }
      : { text: 'Te laat opgelost', tone: 'bg-slate-200 text-slate-700' }
  }

  // Reactietijd uit het contract: zolang er nog niet gereageerd is, gaat die voor.
  const responseDue = parseDate(ticket.response_due_at)
  if (responseDue && !ticket.first_response_at && ticket.status === 'Open') {
    const left = responseDue.getTime() - now
    if (left < 0) {
      return { text: `Reactie te laat · ${formatDuration(left)}`, tone: 'bg-red-600 text-white', title: `Reageren vóór ${formatDate(responseDue.toISOString())}` }
    }
    if (left <= 60 * 60 * 1000) {
      return { text: `Reageren binnen ${formatDuration(left)}`, tone: 'bg-amber-200 text-amber-900', title: `Reageren vóór ${formatDate(responseDue.toISOString())}` }
    }
  }

  if (ticket.status === PAUSE_STATUS) {
    return { text: 'SLA gepauzeerd', tone: 'bg-sky-100 text-sky-900', title: 'De klok staat stil zolang op de klant wordt gewacht' }
  }

  const left = due.getTime() - now
  if (left < 0) {
    return { text: `Te laat · ${formatDuration(left)}`, tone: 'bg-red-600 text-white', title: `Deadline was ${formatDate(due.toISOString())}` }
  }
  if (left <= 4 * 60 * 60 * 1000) {
    return { text: `Nog ${formatDuration(left)}`, tone: 'bg-amber-200 text-amber-900', title: `Deadline ${formatDate(due.toISOString())}` }
  }
  return { text: `Deadline ${formatDate(due.toISOString())}`, tone: 'bg-slate-100 text-slate-700' }
}
