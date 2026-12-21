import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'

// GET  /api/categories        -> categorieën (beheerders zien ook uitgeschakelde)
// POST /api/categories {name}  -> categorie toevoegen (alleen beheerder)
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const user = await requireUser(req, res)
      if (!user) return

      let query = supabase
        .from('categories')
        .select('id, name, active, sort_order')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true })

      if (user.role !== 'beheerder') query = query.eq('active', true)

      const { data, error } = await query
      if (error) return dbError(res, error)
      return res.status(200).json(data)
    }

    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return

    const body = readBody(req)
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 50) {
      return res.status(400).json({ error: 'Naam is verplicht (max. 50 tekens)' })
    }

    const { data: existing, error: existingError } = await supabase
      .from('categories')
      .select('id')
      .eq('name', name)
      .maybeSingle()

    if (existingError) return dbError(res, existingError)
    if (existing) return res.status(409).json({ error: 'Deze categorie bestaat al' })

    const { data: last } = await supabase
      .from('categories')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1)

    const sortOrder = (last?.[0]?.sort_order ?? 0) + 10

    const { data, error } = await supabase
      .from('categories')
      .insert({ name, sort_order: sortOrder })
      .select('id, name, active, sort_order')
      .single()

    if (error) return dbError(res, error)
    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
