import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { logEvents, getTicket } from '../../../_lib/events.js'
import { CLOSED_STATUSES } from '../../../_lib/sla.js'

// POST /api/tickets/:id/links { linked_ticket_id, kind: 'gerelateerd' | 'dubbel', close? }
// kind 'dubbel' betekent: dit ticket is een dubbel van linked_ticket_id.
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    const body = readBody(req)
    const otherId = parseId(body?.linked_ticket_id)
    const kind = body?.kind

    if (!id || !otherId) return res.status(400).json({ error: 'Ongeldig ticketnummer' })
    if (id === otherId) return res.status(400).json({ error: 'Een ticket kan niet aan zichzelf gekoppeld worden' })
    if (!['gerelateerd', 'dubbel'].includes(kind)) return res.status(400).json({ error: 'Kies gerelateerd of dubbel' })

    const [ticket, other] = await Promise.all([getTicket(id), getTicket(otherId)])
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })
    if (!other) return res.status(404).json({ error: `Ticket #${otherId} bestaat niet` })

    const supabase = getSupabase()
    const [a, b] = await Promise.all([
      supabase.from('ticket_links').select('id').eq('ticket_id', id).eq('linked_ticket_id', otherId).maybeSingle(),
      supabase.from('ticket_links').select('id').eq('ticket_id', otherId).eq('linked_ticket_id', id).maybeSingle()
    ])
    if (a.data || b.data) return res.status(409).json({ error: 'Deze tickets zijn al gekoppeld' })

    if (kind === 'dubbel') {
      const { data: already } = await supabase.from('ticket_links').select('id').eq('ticket_id', id).eq('kind', 'dubbel').maybeSingle()
      if (already) return res.status(409).json({ error: 'Dit ticket is al als dubbel gemarkeerd' })
    }

    const { data, error } = await supabase
      .from('ticket_links')
      .insert({ ticket_id: id, linked_ticket_id: otherId, kind, created_by: user.id })
      .select('*')
      .single()
    if (error) return dbError(res, error)

    const now = new Date().toISOString()
    const events = [{ type: kind === 'dubbel' ? 'duplicate_of' : 'link_added', old_value: null, new_value: String(otherId) }]

    if (kind === 'dubbel' && body.close === true && !CLOSED_STATUSES.includes(ticket.status)) {
      await supabase.from('tickets')
        .update({ status: 'Gesloten', resolved_at: now, sla_paused_at: null, updated_by: user.id, updated_at: now })
        .eq('id', id)
      events.push({ type: 'status', old_value: ticket.status, new_value: 'Gesloten' })
    } else {
      await supabase.from('tickets').update({ updated_by: user.id, updated_at: now }).eq('id', id)
    }

    await Promise.all([
      logEvents(id, user.id, events),
      logEvents(otherId, user.id, [{ type: kind === 'dubbel' ? 'has_duplicate' : 'link_added', old_value: null, new_value: String(id) }])
    ])

    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
