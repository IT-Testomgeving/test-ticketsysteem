import { parseDate } from './format.js'
import { CLOSED_STATUSES, isOverdue } from './sla.js'

const DAY = 24 * 60 * 60 * 1000

// Maandag 00:00 (lokale tijd) van de week waarin date valt.
export function weekStart(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return d
}

function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function countBy(list, key, order = []) {
  const counts = new Map(order.map(k => [k, 0]))
  for (const item of list) {
    const k = key(item)
    counts.set(k, (counts.get(k) || 0) + 1)
  }
  return [...counts].map(([label, value]) => ({ label, value }))
}

export function computeStats(tickets, { days = 90, now = Date.now(), nameOf = id => id, categories = [], clientName = () => null } = {}) {
  const from = now - days * DAY
  const created = tickets.filter(t => (parseDate(t.created_at)?.getTime() ?? 0) >= from)
  const resolved = tickets.filter(t => {
    const r = parseDate(t.resolved_at)?.getTime()
    return r && r >= from && CLOSED_STATUSES.includes(t.status)
  })
  const open = tickets.filter(t => !CLOSED_STATUSES.includes(t.status))

  // Oplostijd in uren (kalendertijd), van aanmaken tot opgelost.
  const hours = resolved
    .map(t => (parseDate(t.resolved_at) - parseDate(t.created_at)) / 3600000)
    .filter(h => Number.isFinite(h) && h >= 0)

  const withDeadline = resolved.filter(t => t.due_at)
  const onTime = withDeadline.filter(t => parseDate(t.resolved_at) <= parseDate(t.due_at)).length

  // Weken: van de week van "from" tot en met deze week.
  const weeks = []
  for (let w = weekStart(from); w.getTime() <= now; w = new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7)) {
    weeks.push({ start: w, created: 0, resolved: 0 })
  }
  const weekIndex = date => {
    const start = weekStart(date).getTime()
    return weeks.findIndex(w => w.start.getTime() === start)
  }
  for (const t of created) {
    const i = weekIndex(parseDate(t.created_at))
    if (i >= 0) weeks[i].created++
  }
  for (const t of resolved) {
    const i = weekIndex(parseDate(t.resolved_at))
    if (i >= 0) weeks[i].resolved++
  }

  const categoryOrder = categories.map(c => c.name)
  const byCategory = countBy(open, t => t.category || 'Geen categorie', categoryOrder)
    .filter(r => r.value > 0)
    .sort((a, b) => b.value - a.value)

  const byAssignee = countBy(open, t => (t.assigned_to ? nameOf(t.assigned_to) : 'Niet toegewezen'))
    .sort((a, b) => b.value - a.value)

  // Klanttevredenheid over tickets die in de periode zijn opgelost.
  const rated = resolved.filter(t => t.satisfaction)
  const positive = rated.filter(t => t.satisfaction === 'positief').length
  const perClient = new Map()
  for (const t of rated) {
    const key = t.client_id ? clientName(t.client_id) || 'Onbekende klant' : 'Geen klant'
    const entry = perClient.get(key) || { label: key, positive: 0, negative: 0 }
    t.satisfaction === 'positief' ? entry.positive++ : entry.negative++
    perClient.set(key, entry)
  }
  const satisfactionByClient = [...perClient.values()]
    .map(e => ({ ...e, value: Math.round((e.positive / (e.positive + e.negative)) * 100) }))
    .sort((a, b) => a.value - b.value || (b.positive + b.negative) - (a.positive + a.negative))

  const byClient = countBy(open, t => (t.client_id ? clientName(t.client_id) || 'Onbekende klant' : 'Geen klant'))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10)

  return {
    byClient,
    satisfactionByClient,
    satisfaction: { rated: rated.length, positive, score: rated.length ? Math.round((positive / rated.length) * 100) : null },
    totals: {
      open: open.length,
      overdue: open.filter(t => isOverdue(t, now)).length,
      created: created.length,
      resolved: resolved.length,
      medianHours: median(hours),
      slaScore: withDeadline.length ? Math.round((onTime / withDeadline.length) * 100) : null,
      slaCount: withDeadline.length
    },
    weeks,
    byStatus: countBy(tickets, t => t.status, ['Open', 'In behandeling', 'Wacht op klant', 'Opgelost', 'Gesloten']),
    byPriority: countBy(open, t => t.priority, ['Kritiek', 'Hoog', 'Normaal', 'Laag']),
    byCategory,
    byAssignee
  }
}

export function formatHours(hours) {
  if (hours === null || hours === undefined) return '–'
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours < 48) return `${Math.round(hours * 10) / 10} uur`.replace('.', ',')
  return `${Math.round((hours / 24) * 10) / 10} dagen`.replace('.', ',')
}
