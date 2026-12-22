import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { parseContract, normalizeContract } from '../../../_lib/contracts.js'
import { recalculateOpenDeadlines } from '../../../_lib/daysoff.js'

// GET  /api/clients/:id/contracts -> contracten van een klant
// POST /api/clients/:id/contracts -> contract toevoegen (alleen beheerder)
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res, req.method === 'POST' ? { role: 'beheerder' } : {})
    if (!user) return
    const clientId = parseId(req.query.id)
    if (!clientId) return res.status(400).json({ error: 'Ongeldige klant' })
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('client_contracts').select('*').eq('client_id', clientId)
        .order('start_date', { ascending: false })
      if (error) return dbError(res, error)
      return res.status(200).json(data.map(normalizeContract))
    }

    const { data: client } = await supabase.from('clients').select('id').eq('id', clientId).maybeSingle()
    if (!client) return res.status(404).json({ error: 'Klant niet gevonden' })

    const parsed = parseContract(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const { data, error } = await supabase.from('client_contracts')
      .insert({ ...parsed.value, client_id: clientId, created_by: user.id })
      .select('*').single()
    if (error) return dbError(res, error)

    const updated = await recalculateOpenDeadlines(clientId)
    return res.status(201).json({ ...normalizeContract(data), recalculated: updated })
  } catch (err) {
    return dbError(res, err)
  }
}
