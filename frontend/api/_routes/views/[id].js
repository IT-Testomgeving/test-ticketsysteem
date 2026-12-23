import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseConfig, parseName } from '../../_lib/views.js'

// PATCH  /api/views/:id { name?, config? } -> eigen weergave, of gedeelde (beheerder)
// DELETE /api/views/:id
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige weergave' })
    const supabase = getSupabase()
    const { data: view } = await supabase.from('saved_views').select('*').eq('id', id).maybeSingle()
    if (!view || (!view.shared && view.owner_id !== user.id)) return res.status(404).json({ error: 'Weergave niet gevonden' })
    const allowed = view.shared ? user.role === 'beheerder' : view.owner_id === user.id
    if (!allowed) return res.status(403).json({ error: 'Alleen een beheerder kan gedeelde weergaven wijzigen' })

    if (req.method === 'DELETE') {
      const { error } = await supabase.from('saved_views').delete().eq('id', id)
      if (error) return dbError(res, error)
      return res.status(200).json({ message: 'Weergave verwijderd' })
    }
    const body = readBody(req) || {}
    const update = {}
    if ('name' in body) {
      const name = parseName(body.name)
      if (name.error) return res.status(400).json({ error: name.error })
      update.name = name.value
    }
    if ('config' in body) {
      const config = parseConfig(body.config)
      if (config.error) return res.status(400).json({ error: config.error })
      update.config = config.value
    }
    if (!Object.keys(update).length) return res.status(400).json({ error: 'Niets om te wijzigen' })
    const { data, error } = await supabase.from('saved_views').update(update).eq('id', id).select('*').single()
    if (error) return dbError(res, error)
    return res.status(200).json({ ...data, mine: data.owner_id === user.id })
  } catch (err) {
    return dbError(res, err)
  }
}
