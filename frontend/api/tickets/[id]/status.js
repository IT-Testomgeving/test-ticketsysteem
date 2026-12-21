import { getSupabase, readBody, parseId, methodNotAllowed, dbError, STATUSES } from '../../_lib/supabase.js'

// PATCH /api/tickets/:id/status  -> status van een ticket aanpassen
export default async function handler(req, res) {
  if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH'])

  try {
    const id = parseId(req.query.id)
    const body = readBody(req)
    const status = body?.status

    if (!id || !STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Ongeldig ID of status' })
    }

    const { data, error } = await getSupabase()
      .from('tickets')
      .update({ status })
      .eq('id', id)
      .select('id')

    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
    return res.status(200).json({ message: 'Status bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
