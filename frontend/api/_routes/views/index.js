import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseConfig, parseName } from '../../_lib/views.js'

// GET  /api/views -> eigen weergaven + gedeelde weergaven
// POST /api/views { name, config, shared } -> opslaan (delen alleen door een beheerder)
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('saved_views').select('*').order('name', { ascending: true })
      if (error) {
        console.error('Weergaven ophalen mislukt:', error.message)
        return res.status(200).json([])
      }
      return res.status(200).json(data.filter(v => v.shared || v.owner_id === user.id).map(v => ({ ...v, mine: v.owner_id === user.id })))
    }

    const body = readBody(req) || {}
    const name = parseName(body.name)
    if (name.error) return res.status(400).json({ error: name.error })
    const config = parseConfig(body.config)
    if (config.error) return res.status(400).json({ error: config.error })
    const shared = body.shared === true
    if (shared && user.role !== 'beheerder') return res.status(403).json({ error: 'Alleen beheerders kunnen weergaven met het team delen' })

    const { data: existing } = await supabase.from('saved_views').select('id, name, owner_id, shared')
    if ((existing || []).some(v => v.name.toLowerCase() === name.value.toLowerCase() && (shared ? v.shared : v.owner_id === user.id && !v.shared))) {
      return res.status(409).json({ error: 'Er is al een weergave met deze naam' })
    }
    const { data, error } = await supabase.from('saved_views')
      .insert({ name: name.value, config: config.value, shared, owner_id: user.id }).select('*').single()
    if (error) return dbError(res, error)
    return res.status(201).json({ ...data, mine: true })
  } catch (err) {
    return dbError(res, err)
  }
}
