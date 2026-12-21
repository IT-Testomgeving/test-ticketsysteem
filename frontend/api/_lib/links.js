import { getSupabase } from './supabase.js'

// Alle koppelingen van een ticket (beide richtingen), met gegevens van het andere ticket.
export async function linksFor(ticketId) {
  const supabase = getSupabase()
  const [a, b] = await Promise.all([
    supabase.from('ticket_links').select('*').eq('ticket_id', ticketId),
    supabase.from('ticket_links').select('*').eq('linked_ticket_id', ticketId)
  ])
  if (a.error || b.error) {
    console.error('Koppelingen ophalen mislukt:', (a.error || b.error).message)
    return []
  }
  const rows = [...a.data, ...b.data]
  const otherIds = [...new Set(rows.map(r => (r.ticket_id === ticketId ? r.linked_ticket_id : r.ticket_id)))]
  if (!otherIds.length) return []

  const { data: others } = await supabase.from('tickets').select('id, title, status, client_id').in('id', otherIds)
  const byId = new Map((others || []).map(t => [t.id, t]))

  return rows.map(r => {
    const outgoing = r.ticket_id === ticketId
    const otherId = outgoing ? r.linked_ticket_id : r.ticket_id
    // relation: 'gerelateerd' | 'dubbel_van' (dit ticket is dubbel) | 'heeft_dubbel' (ander is dubbel van dit)
    const relation = r.kind === 'gerelateerd' ? 'gerelateerd' : outgoing ? 'dubbel_van' : 'heeft_dubbel'
    return { id: r.id, relation, other: byId.get(otherId) || { id: otherId, title: '(verwijderd)', status: null } }
  })
}

// Voor de ticketlijst: van welk ticket is elk ticket een dubbel?
export async function duplicateOfMap() {
  const { data, error } = await getSupabase().from('ticket_links').select('ticket_id, linked_ticket_id').eq('kind', 'dubbel')
  if (error) return new Map()
  return new Map(data.map(r => [r.ticket_id, r.linked_ticket_id]))
}
