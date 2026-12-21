import { getSupabase } from './supabase.js'
import { notifyChange } from './realtime.js'

// Velden die in het activiteitenlog komen als ze veranderen.
export const TRACKED_FIELDS = ['title', 'description', 'priority', 'status', 'assigned_to', 'category', 'client_id', 'contact_id']

function asText(value) {
  return value === null || value === undefined ? null : String(value)
}

// Vergelijkt oud en nieuw ticket en geeft een lijst gebeurtenissen terug.
export function diffEvents(before, changes) {
  return TRACKED_FIELDS
    .filter(field => field in changes && asText(before?.[field]) !== asText(changes[field]))
    .map(field => ({
      type: field,
      old_value: field === 'description' ? null : asText(before?.[field]),
      new_value: field === 'description' ? null : asText(changes[field])
    }))
}

// Schrijft gebeurtenissen weg. Een mislukt log mag de wijziging zelf niet laten mislukken.
export async function logEvents(ticketId, actorId, events) {
  if (!events.length) return

  const [{ error }] = await Promise.all([
    getSupabase()
      .from('ticket_events')
      .insert(events.map(e => ({ ...e, ticket_id: ticketId, actor_id: actorId }))),
    notifyChange(ticketId, events[0].type)
  ])

  if (error) console.error('Activiteit vastleggen mislukt:', error.message)
}

export async function getTicket(id) {
  const { data, error } = await getSupabase()
    .from('tickets')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  return data
}
