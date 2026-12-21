import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'

// PATCH /api/categories/:id { name?, active? }  (alleen beheerder)
// Hernoemen past bestaande tickets automatisch mee aan (on update cascade).
export default async function handler(req, res) {
  if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH'])

  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return

    const id = parseId(req.query.id)
    const body = readBody(req)
    if (!id || !body) return res.status(400).json({ error: 'Ongeldige categorie' })

    const changes = {}

    if ('name' in body) {
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (!name || name.length > 50) return res.status(400).json({ error: 'Ongeldige naam' })
      changes.name = name
    }
    if ('active' in body) {
      if (typeof body.active !== 'boolean') return res.status(400).json({ error: 'Ongeldige waarde' })
      changes.active = body.active
    }
    if (!Object.keys(changes).length) return res.status(400).json({ error: 'Niets om te wijzigen' })

    const supabase = getSupabase()

    if (changes.name) {
      const { data: clash } = await supabase
        .from('categories')
        .select('id')
        .eq('name', changes.name)
        .neq('id', id)
        .maybeSingle()
      if (clash) return res.status(409).json({ error: 'Deze categorie bestaat al' })
    }

    const { data, error } = await supabase
      .from('categories')
      .update(changes)
      .eq('id', id)
      .select('id')

    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Categorie niet gevonden' })
    return res.status(200).json({ message: 'Categorie bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
