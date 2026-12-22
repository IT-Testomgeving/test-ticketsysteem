import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { parseBundle, normalizeBundle, bundleSummaries } from '../../../_lib/bundles.js'

// GET  /api/clients/:id/bundles -> strippenkaart van een klant met saldo
// POST /api/clients/:id/bundles -> uren bijkopen (alleen beheerder)
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res, req.method === 'POST' ? { role: 'beheerder' } : {})
    if (!user) return
    const clientId = parseId(req.query.id)
    if (!clientId) return res.status(400).json({ error: 'Ongeldige klant' })
    const supabase = getSupabase()

    if (req.method === 'POST') {
      const { data: client } = await supabase.from('clients').select('id').eq('id', clientId).maybeSingle()
      if (!client) return res.status(404).json({ error: 'Klant niet gevonden' })
      const parsed = parseBundle(readBody(req))
      if (parsed.error) return res.status(400).json({ error: parsed.error })
      const { data, error } = await supabase.from('hour_bundles')
        .insert({ ...parsed.value, client_id: clientId, created_by: user.id }).select('*').single()
      if (error) return dbError(res, error)
      return res.status(201).json(normalizeBundle(data))
    }

    const summary = (await bundleSummaries(clientId)).get(clientId)
    return res.status(200).json(summary || { purchased: 0, used: 0, balance: 0, since: null, bundles: [] })
  } catch (err) {
    return dbError(res, err)
  }
}
