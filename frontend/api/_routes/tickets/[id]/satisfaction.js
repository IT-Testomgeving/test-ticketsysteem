import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { logEvents, getTicket } from '../../../_lib/events.js'
import { CLOSED_STATUSES } from '../../../_lib/sla.js'

// PATCH /api/tickets/:id/satisfaction
//   { rating: 'positief' | 'negatief' | null, comment?, reopen? }
// Legt de reactie van de klant vast op een afgehandeld ticket. Bij 'negatief' kan
// het ticket meteen heropend worden.
export default async function handler(req, res) {
  if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    const body = readBody(req)
    if (!id || !body) return res.status(400).json({ error: 'Ongeldig verzoek' })

    const rating = body.rating
    if (rating !== null && !['positief', 'negatief'].includes(rating)) {
      return res.status(400).json({ error: 'Kies duim omhoog of omlaag' })
    }
    const comment = typeof body.comment === 'string' ? body.comment.trim() : ''
    if (comment.length > 2000) return res.status(400).json({ error: 'Opmerking is te lang (max. 2000 tekens)' })

    const ticket = await getTicket(id)
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })
    if (!CLOSED_STATUSES.includes(ticket.status)) {
      return res.status(400).json({ error: 'Tevredenheid leg je vast nadat het ticket is opgelost' })
    }

    const now = new Date().toISOString()
    const update = rating === null
      ? { satisfaction: null, satisfaction_comment: null, satisfaction_at: null, satisfaction_by: null }
      : { satisfaction: rating, satisfaction_comment: comment || null, satisfaction_at: now, satisfaction_by: user.id }

    const events = [{ type: 'satisfaction', old_value: ticket.satisfaction || null, new_value: rating }]

    if (rating === 'negatief' && body.reopen === true) {
      Object.assign(update, { status: 'Open', resolved_at: null })
      events.push({ type: 'status', old_value: ticket.status, new_value: 'Open' })
    }

    const { error } = await getSupabase()
      .from('tickets')
      .update({ ...update, updated_by: user.id, updated_at: now })
      .eq('id', id)
    if (error) return dbError(res, error)

    await logEvents(id, user.id, events)
    return res.status(200).json({ message: 'Tevredenheid vastgelegd' })
  } catch (err) {
    return dbError(res, err)
  }
}
