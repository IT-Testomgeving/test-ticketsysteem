import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseArticle } from '../../_lib/kb.js'

// PATCH  /api/kb/:id -> artikel bewerken (iedereen van ICT)
// DELETE /api/kb/:id -> artikel verwijderen (auteur of beheerder)
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig artikel' })

    const supabase = getSupabase()
    const { data: article, error: findError } = await supabase.from('kb_articles').select('id, created_by').eq('id', id).maybeSingle()
    if (findError) return dbError(res, findError)
    if (!article) return res.status(404).json({ error: 'Artikel niet gevonden' })

    if (req.method === 'DELETE') {
      if (user.role !== 'beheerder' && article.created_by !== user.id) {
        return res.status(403).json({ error: 'Alleen de auteur of een beheerder kan dit artikel verwijderen' })
      }
      const { error } = await supabase.from('kb_articles').delete().eq('id', id)
      if (error) return dbError(res, error)
      return res.status(200).json({ message: 'Artikel verwijderd' })
    }

    const parsed = await parseArticle(readBody(req), { partial: true })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (!Object.keys(parsed.value).length) return res.status(400).json({ error: 'Niets om te wijzigen' })

    const { error } = await supabase.from('kb_articles')
      .update({ ...parsed.value, updated_by: user.id, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) return dbError(res, error)
    return res.status(200).json({ message: 'Artikel bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
