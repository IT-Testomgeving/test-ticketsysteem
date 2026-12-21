import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { logEvents, getTicket } from '../../../_lib/events.js'

// POST   /api/tickets/:id/assets { asset_id }  -> apparaat koppelen
// DELETE /api/tickets/:id/assets?asset_id=..   -> ontkoppelen
export default async function handler(req, res) {
  if (!['POST', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['POST', 'DELETE'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    const assetId = parseId(req.method === 'POST' ? readBody(req)?.asset_id : req.query.asset_id)
    if (!id || !assetId) return res.status(400).json({ error: 'Ongeldig ticket of apparaat' })

    const supabase = getSupabase()
    const [ticket, assetResult] = await Promise.all([
      getTicket(id),
      supabase.from('assets').select('id, client_id, brand_model, asset_tag').eq('id', assetId).maybeSingle()
    ])
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })
    const asset = assetResult.data
    if (!asset) return res.status(404).json({ error: 'Apparaat niet gevonden' })
    const label = asset.asset_tag ? `${asset.brand_model} (${asset.asset_tag})` : asset.brand_model

    if (req.method === 'POST') {
      if (ticket.client_id && asset.client_id && ticket.client_id !== asset.client_id) {
        return res.status(400).json({ error: 'Dit apparaat hoort bij een andere klant' })
      }
      const { data: exists } = await supabase.from('ticket_assets').select('asset_id').eq('ticket_id', id).eq('asset_id', assetId).maybeSingle()
      if (exists) return res.status(409).json({ error: 'Apparaat is al gekoppeld' })
      const { error } = await supabase.from('ticket_assets').insert({ ticket_id: id, asset_id: assetId })
      if (error) return dbError(res, error)
      await logEvents(id, user.id, [{ type: 'asset_added', old_value: null, new_value: label }])
      return res.status(201).json({ message: 'Apparaat gekoppeld' })
    }

    const { data, error } = await supabase.from('ticket_assets').delete().eq('ticket_id', id).eq('asset_id', assetId).select('asset_id')
    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Koppeling niet gevonden' })
    await logEvents(id, user.id, [{ type: 'asset_removed', old_value: label, new_value: null }])
    return res.status(200).json({ message: 'Apparaat ontkoppeld' })
  } catch (err) {
    return dbError(res, err)
  }
}
