import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseContract, normalizeContract } from '../../_lib/contracts.js'
import { recalculateOpenDeadlines } from '../../_lib/daysoff.js'

// PATCH  /api/contracts/:id -> contract wijzigen (alleen beheerder)
// DELETE /api/contracts/:id -> contract verwijderen (alleen beheerder)
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res, { role: 'beheerder' })
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig contract' })
    const supabase = getSupabase()

    const { data: before, error: readError } = await supabase.from('client_contracts').select('*').eq('id', id).maybeSingle()
    if (readError) return dbError(res, readError)
    if (!before) return res.status(404).json({ error: 'Contract niet gevonden' })

    if (req.method === 'DELETE') {
      const { error } = await supabase.from('client_contracts').delete().eq('id', id)
      if (error) return dbError(res, error)
      await recalculateOpenDeadlines(before.client_id)
      return res.status(200).json({ message: 'Contract verwijderd' })
    }

    const parsed = parseContract(readBody(req), { partial: true, current: normalizeContract(before) })
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const { data, error } = await supabase.from('client_contracts')
      .update({ ...parsed.value, updated_at: new Date().toISOString() })
      .eq('id', id).select('*').single()
    if (error) return dbError(res, error)

    const updated = await recalculateOpenDeadlines(before.client_id)
    return res.status(200).json({ ...normalizeContract(data), recalculated: updated })
  } catch (err) {
    return dbError(res, err)
  }
}
