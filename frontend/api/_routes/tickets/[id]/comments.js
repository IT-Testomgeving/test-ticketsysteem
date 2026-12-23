import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser, isStaff } from '../../../_lib/auth.js'
import { getTicket } from '../../../_lib/events.js'
import { notifyChange } from '../../../_lib/realtime.js'
import { notifyTicket } from '../../../_lib/notify.js'
import { notifyMentions } from '../../../_lib/inbox.js'

const COMMENT_KINDS = ['notitie', 'gebeld', 'gemaild', 'bezoek']

// POST /api/tickets/:id/comments  { body, internal }
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    const body = readBody(req)
    const text = typeof body?.body === 'string' ? body.body.trim() : ''

    if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })
    const kind = body?.kind === undefined ? 'notitie' : body.kind
    if (!COMMENT_KINDS.includes(kind)) return res.status(400).json({ error: 'Ongeldige soort opmerking' })
    if (!text || text.length > 5000) {
      return res.status(400).json({ error: 'Opmerking mag niet leeg zijn (max. 5000 tekens)' })
    }

    const ticket = await getTicket(id)
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })

    const supabase = getSupabase()
    const now = new Date().toISOString()

    const { data, error } = await supabase
      .from('ticket_comments')
      .insert({ ticket_id: id, author_id: user.id, body: text, kind, internal: isStaff(user) && body.internal === true })
      .select('*')
      .single()

    if (error) return dbError(res, error)

    // Ticket krijgt een nieuwe "laatst gewijzigd", zodat het bovenaan komt bij sorteren.
    // De eerste opmerking geldt als eerste reactie (voor de reactietijd uit het contract).
    const firstResponse = 'first_response_at' in ticket && !ticket.first_response_at ? { first_response_at: now } : {}
    await supabase.from('tickets').update({ updated_by: user.id, updated_at: now, ...firstResponse }).eq('id', id)
    await Promise.all([
      notifyChange(id, 'comment'),
      notifyTicket('comment', { req, actor: user, ticket, extra: { body: text, internal: data.internal } }),
      text.includes('@') ? notifyMentions({ text, ticket, actor: user }) : null
    ])

    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
