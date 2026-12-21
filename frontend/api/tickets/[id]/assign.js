import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser, isActiveUser, isUuid } from '../../_lib/auth.js'

// PATCH /api/tickets/:id/assign  { assigned_to: <gebruikers-id> | null }
export default async function handler(req, res) {
  if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH'])

  try {
    const user = await requireUser(req, res)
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

    const { data, error } = await getSupabase()
      .from('tickets')
      .update({
        assigned_to: assignedTo,
        updated_by: user.id,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select('id')

    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
    return res.status(200).json({ message: 'Toewijzing bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
