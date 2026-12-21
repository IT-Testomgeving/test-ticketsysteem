import { getSupabase, readBody, parseId, methodNotAllowed, dbError, PRIORITIES } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'

// PATCH  /api/tickets/:id  -> ticket bewerken
// DELETE /api/tickets/:id  -> ticket verwijderen
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })

    const supabase = getSupabase()

    if (req.method === 'PATCH') {
      const body = readBody(req)
      if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })

      const { title, description, priority } = body

      if (typeof title !== 'string' || !title.trim() || title.length > 200) {
        return res.status(400).json({ error: 'Ongeldige titel' })
      }
      if (typeof description !== 'string' || description.length > 5000) {
        return res.status(400).json({ error: 'Ongeldige omschrijving' })
      }
      if (!PRIORITIES.includes(priority)) {
        return res.status(400).json({ error: 'Ongeldige prioriteit' })
      }

      const { data, error } = await supabase
        .from('tickets')
        .update({
          title: title.trim(),
          description,
          priority,
          updated_by: user.id,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select('id')

      if (error) return dbError(res, error)
      if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
      return res.status(200).json({ message: 'Ticket bijgewerkt' })
    }

    const { data, error } = await supabase
      .from('tickets')
      .delete()
      .eq('id', id)
      .select('id')

    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
    return res.status(200).json({ message: 'Ticket verwijderd' })
  } catch (err) {
    return dbError(res, err)
  }
}
