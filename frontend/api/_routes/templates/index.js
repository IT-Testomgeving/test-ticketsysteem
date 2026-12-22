import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseTemplate, nameTaken } from '../../_lib/templates.js'

// GET  /api/templates -> alle sjablonen
// POST /api/templates -> sjabloon toevoegen
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('templates').select('*').order('name', { ascending: true })
      if (error) {
        console.error('Sjablonen ophalen mislukt:', error.message)
        return res.status(200).json([])
      }
      return res.status(200).json(data)
    }
    const parsed = await parseTemplate(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (await nameTaken(parsed.value.type, parsed.value.name)) return res.status(409).json({ error: 'Er is al een sjabloon met deze naam' })
    const { data, error } = await supabase.from('templates').insert({ checklist: [], ...parsed.value, created_by: user.id }).select('*').single()
    if (error) return dbError(res, error)
    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
