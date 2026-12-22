import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseTemplate, nameTaken } from '../../_lib/templates.js'

// PATCH/DELETE /api/templates/:id
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig sjabloon' })
    const supabase = getSupabase()
    const { data: current } = await supabase.from('templates').select('*').eq('id', id).maybeSingle()
    if (!current) return res.status(404).json({ error: 'Sjabloon niet gevonden' })

    if (req.method === 'DELETE') {
      const { error } = await supabase.from('templates').delete().eq('id', id)
      if (error) return dbError(res, error)
      return res.status(200).json({ message: 'Sjabloon verwijderd' })
    }
    const parsed = await parseTemplate(readBody(req), { partial: true, current })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (parsed.value.name && await nameTaken(current.type, parsed.value.name, id)) {
      return res.status(409).json({ error: 'Er is al een sjabloon met deze naam' })
    }
    const { data, error } = await supabase.from('templates')
      .update({ ...parsed.value, updated_at: new Date().toISOString() }).eq('id', id).select('*').single()
    if (error) return dbError(res, error)
    return res.status(200).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
