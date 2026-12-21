import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseContact } from '../../_lib/clients.js'

// PATCH  /api/contacts/:id -> contactpersoon wijzigen
// DELETE /api/contacts/:id -> contactpersoon verwijderen (tickets houden hun klant)
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige contactpersoon' })
    const supabase = getSupabase()

    if (req.method === 'PATCH') {
      const parsed = parseContact(readBody(req), { partial: true })
      if (parsed.error) return res.status(400).json({ error: parsed.error })
      if (!Object.keys(parsed.value).length) return res.status(400).json({ error: 'Niets om te wijzigen' })

      const { data, error } = await supabase.from('client_contacts').update(parsed.value).eq('id', id).select('id')
      if (error) return dbError(res, error)
      if (!data.length) return res.status(404).json({ error: 'Contactpersoon niet gevonden' })
      return res.status(200).json({ message: 'Contactpersoon bijgewerkt' })
    }

    // Verwijzingen in tickets leegmaken (de database doet dit ook via on delete set null).
    await supabase.from('tickets').update({ contact_id: null }).eq('contact_id', id)
    const { data, error } = await supabase.from('client_contacts').delete().eq('id', id).select('id')
    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Contactpersoon niet gevonden' })
    return res.status(200).json({ message: 'Contactpersoon verwijderd' })
  } catch (err) {
    return dbError(res, err)
  }
}
