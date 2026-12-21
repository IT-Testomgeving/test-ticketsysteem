import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseAsset, normalizeAsset } from '../../_lib/assets.js'

// GET   /api/assets/:id -> apparaat + tickethistorie
// PATCH /api/assets/:id -> apparaat wijzigen
export default async function handler(req, res) {
  if (!['GET', 'PATCH'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PATCH'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig apparaat' })

    const supabase = getSupabase()
    const { data: asset, error } = await supabase.from('assets').select('*').eq('id', id).maybeSingle()
    if (error) return dbError(res, error)
    if (!asset) return res.status(404).json({ error: 'Apparaat niet gevonden' })

    if (req.method === 'GET') {
      const { data: links } = await supabase.from('ticket_assets').select('ticket_id').eq('asset_id', id)
      const ids = (links || []).map(l => l.ticket_id)
      let tickets = []
      if (ids.length) {
        const r = await supabase.from('tickets').select('id, title, status, created_at, resolved_at').in('id', ids)
        tickets = (r.data || []).sort((a, b) => b.id - a.id)
      }
      return res.status(200).json({ ...normalizeAsset(asset), tickets })
    }

    const parsed = await parseAsset(readBody(req), { partial: true, current: asset })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (!Object.keys(parsed.value).length) return res.status(400).json({ error: 'Niets om te wijzigen' })

    const { error: updateError } = await supabase.from('assets')
      .update({ ...parsed.value, updated_at: new Date().toISOString() }).eq('id', id)
    if (updateError) return dbError(res, updateError)
    return res.status(200).json({ message: 'Apparaat bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
