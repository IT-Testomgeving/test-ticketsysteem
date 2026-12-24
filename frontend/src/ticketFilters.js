import { isOverdue } from './sla.js'
import { parseDate, formatDate } from './format.js'

export const PRIORITY_RANK = { Kritiek: 4, Hoog: 3, Normaal: 2, Laag: 1 }

export const SORTS = [
  ['nieuwste', 'Nieuwste eerst'],
  ['oudste', 'Oudste eerst'],
  ['prioriteit', 'Prioriteit (hoog eerst)'],
  ['deadline', 'Deadline (eerst verlopen)'],
  ['gewijzigd', 'Laatst gewijzigd']
]

export const VIEWS = [
  ['alle', 'Alle tickets'],
  ['mij', 'Aan mij toegewezen'],
  ['niemand', 'Niet toegewezen'],
  ['aangemaakt', 'Door mij aangemaakt']
]

export const EMPTY_FILTERS = { view: 'alle', priority: '', category: '', assignee: '', client: '', label: '' }

function time(value) {
  return parseDate(value)?.getTime() ?? 0
}

export function filterTickets(tickets, { status = 'Alle', search = '', filters = EMPTY_FILTERS, sort = 'nieuwste' }, { userId = null, now = Date.now(), clientName = () => '' } = {}) {
  const term = search.trim().toLowerCase()

  const result = tickets.filter(ticket => {
    if (status === 'Te laat') {
      if (!isOverdue(ticket, now)) return false
    } else if (status !== 'Alle' && ticket.status !== status) {
      return false
    }

    if (term) {
      const haystack = `#${ticket.id} ${ticket.title} ${ticket.description || ''} ${ticket.category || ''} ${(ticket.labels || []).join(' ')} ${(ticket.client_id && clientName(ticket.client_id)) || ''}`.toLowerCase()
      if (!haystack.includes(term)) return false
    }

    if (filters.view === 'mij' && ticket.assigned_to !== userId) return false
    if (filters.view === 'niemand' && ticket.assigned_to) return false
    if (filters.view === 'aangemaakt' && ticket.created_by !== userId) return false
    if (filters.priority && ticket.priority !== filters.priority) return false
    if (filters.category === '__geen__' && ticket.category) return false
    if (filters.category && filters.category !== '__geen__' && ticket.category !== filters.category) return false
    if (filters.assignee && ticket.assigned_to !== filters.assignee) return false
    if (filters.client === '__geen__' && ticket.client_id) return false
    if (filters.client && filters.client !== '__geen__' && String(ticket.client_id) !== String(filters.client)) return false
    if (filters.label && !(ticket.labels || []).some(l => l.toLocaleLowerCase('nl') === filters.label.toLocaleLowerCase('nl'))) return false

    return true
  })

  const byId = (a, b) => b.id - a.id
  const comparators = {
    nieuwste: (a, b) => time(b.created_at) - time(a.created_at) || byId(a, b),
    oudste: (a, b) => time(a.created_at) - time(b.created_at) || a.id - b.id,
    prioriteit: (a, b) => (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0) || byId(a, b),
    deadline: (a, b) => {
      // Open tickets met deadline eerst (vroegste bovenaan), daarna de rest.
      const da = a.due_at && !['Opgelost', 'Gesloten'].includes(a.status) ? time(a.due_at) : Infinity
      const db = b.due_at && !['Opgelost', 'Gesloten'].includes(b.status) ? time(b.due_at) : Infinity
      return da - db || byId(a, b)
    },
    gewijzigd: (a, b) => time(b.updated_at || b.created_at) - time(a.updated_at || a.created_at) || byId(a, b)
  }

  return result.sort(comparators[sort] || comparators.nieuwste)
}

export function activeFilterCount(filters) {
  return ['priority', 'category', 'assignee', 'client', 'label'].filter(key => filters[key]).length +
    (filters.view !== 'alle' ? 1 : 0)
}

// CSV in Excel-vriendelijk formaat (puntkomma, UTF-8 met BOM).
export function ticketsToCsv(tickets, nameOf = id => id || '', { clientName = () => '', contactName = () => '' } = {}) {
  const columns = [
    ['Nummer', t => t.id],
    ['Titel', t => t.title],
    ['Klant', t => (t.client_id ? clientName(t.client_id) || '' : '')],
    ['Contactpersoon', t => contactName(t)],
    ['Omschrijving', t => t.description || ''],
    ['Status', t => t.status],
    ['Prioriteit', t => t.priority],
    ['Categorie', t => t.category || ''],
    ['Toegewezen aan', t => (t.assigned_to ? nameOf(t.assigned_to) : '')],
    ['Aangemaakt', t => formatDate(t.created_at)],
    ['Aangemaakt door', t => (t.created_by ? nameOf(t.created_by) : '')],
    ['Deadline', t => formatDate(t.due_at)],
    ['Opgelost', t => formatDate(t.resolved_at)],
    ['Laatst gewijzigd', t => formatDate(t.updated_at)]
  ]

  const escape = value => {
    const text = String(value ?? '')
    // Voorkomt dat Excel een cel als formule uitvoert.
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }

  const lines = [
    columns.map(([label]) => label).join(';'),
    ...tickets.map(ticket => columns.map(([, get]) => escape(get(ticket))).join(';'))
  ]

  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

// Alle labels die op tickets staan, op naam (eerste schrijfwijze wint).
export function allLabels(tickets) {
  const map = new Map()
  for (const t of tickets) for (const l of t.labels || []) {
    const key = l.toLocaleLowerCase('nl')
    if (!map.has(key)) map.set(key, l)
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'nl'))
}
