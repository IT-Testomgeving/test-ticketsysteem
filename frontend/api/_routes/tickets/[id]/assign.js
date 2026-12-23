import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser, isActiveUser, isUuid } from '../../../_lib/auth.js'
import { diffEvents, logEvents, getTicket } from '../../../_lib/events.js'
import { notifyTicket } from '../../../_lib/notify.js'
import { notifyAssigned } from '../../../_lib/inbox.js'

// PATCH /api/tickets/:id/assign  { assigned_to: <gebruikers-id> | null }
export default async function handler(req, res) {
  if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH'])

  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return

    const id = parseId(req.query.id)
    const body = readBody(req)

    if (!id || !body || !('assigned_to' in body)) {
      return res.status(400).json({ error: 'Ongeldig ticketnummer of medewerker' })
    }

    const assignedTo = body.assigned_to

    if (assignedTo !== null) {
      if (!isUuid(assignedTo) || !(await isActiveUser(assignedTo))) {
        return res.status(400).json({ error: 'Onbekende of geblokkeerde medewerker' })
      }
    }

    const before = await getTicket(id)
    if (!before) return res.status(404).json({ error: 'Ticket niet gevonden' })

    const { error } = await getSupabase()
      .from('tickets')
      .update({
        assigned_to: assignedTo,
        updated_by: user.id,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)

    if (error) return dbError(res, error)

    await Promise.all([
      logEvents(id, user.id, diffEvents(before, { assigned_to: assignedTo })),
      assignedTo && assignedTo !== before.assigned_to
        ? notifyTicket('assigned', { req, actor: user, ticket: { ...before, assigned_to: assignedTo }, extra: { assignedTo } })
        : null,
      assignedTo && assignedTo !== before.assigned_to ? notifyAssigned({ ticket: before, assignedTo, actor: user }) : null
    ])
    return res.status(200).json({ message: 'Toewijzing bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
