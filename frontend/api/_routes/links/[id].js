import { getSupabase, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { logEvents } from '../../_lib/events.js'

// DELETE /api/links/:id -> koppeling verwijderen
export default async function handler(req, res) {
  if (req.method !== 'DELETE') return methodNotAllowed(res, ['DELETE'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige koppeling' })

    const { data, error } = await getSupabase().from('ticket_links').delete().eq('id', id).select('*')
    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Koppeling niet gevonden' })

    const link = data[0]
    await Promise.all([
      logEvents(link.ticket_id, user.id, [{ type: 'link_removed', old_value: String(link.linked_ticket_id), new_value: null }]),
      logEvents(link.linked_ticket_id, user.id, [{ type: 'link_removed', old_value: String(link.ticket_id), new_value: null }])
    ])
    return res.status(200).json({ message: 'Koppeling verwijderd' })
  } catch (err) {
    return dbError(res, err)
  }
}
