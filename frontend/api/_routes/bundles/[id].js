import { getSupabase, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'

// DELETE /api/bundles/:id -> bundel verwijderen (alleen beheerder, bijv. bij een vergissing)
export default async function handler(req, res) {
  if (req.method !== 'DELETE') return methodNotAllowed(res, ['DELETE'])
  try {
    const user = await requireUser(req, res, { role: 'beheerder' })
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige bundel' })
    const { data, error } = await getSupabase().from('hour_bundles').delete().eq('id', id).select('id')
    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Bundel niet gevonden' })
    return res.status(200).json({ message: 'Bundel verwijderd' })
  } catch (err) {
    return dbError(res, err)
  }
}
