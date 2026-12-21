import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseAsset, normalizeAsset } from '../../_lib/assets.js'

// GET  /api/assets -> alle apparaten (met aantal gekoppelde tickets)
// POST /api/assets -> apparaat toevoegen
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const [assets, links] = await Promise.all([
        supabase.from('assets').select('*').order('brand_model', { ascending: true }),
        supabase.from('ticket_assets').select('asset_id')
      ])
      if (assets.error) return dbError(res, assets.error)
      const counts = new Map()
      for (const l of links.data || []) counts.set(l.asset_id, (counts.get(l.asset_id) || 0) + 1)
      return res.status(200).json(assets.data.map(a => ({ ...normalizeAsset(a), ticket_count: counts.get(a.id) || 0 })))
    }

    const parsed = await parseAsset(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const { data, error } = await supabase.from('assets').insert({ status: 'In gebruik', ...parsed.value }).select('*').single()
    if (error) return dbError(res, error)
    return res.status(201).json(normalizeAsset(data))
  } catch (err) {
    return dbError(res, err)
  }
}
