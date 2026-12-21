import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseArticle } from '../../_lib/kb.js'

// GET  /api/kb -> alle artikelen
// POST /api/kb -> artikel toevoegen
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('kb_articles').select('*').order('title', { ascending: true })
      if (error) return dbError(res, error)
      return res.status(200).json(data)
    }

    const parsed = await parseArticle(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const now = new Date().toISOString()
    const { data, error } = await supabase
      .from('kb_articles')
      .insert({ ...parsed.value, created_by: user.id, updated_by: user.id, updated_at: now })
      .select('*')
      .single()
    if (error) return dbError(res, error)
    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
