import { getSupabase, readBody, methodNotAllowed, dbError } from '../_lib/supabase.js'
import { requireUser } from '../_lib/auth.js'

// GET  /api/inbox -> mijn laatste 50 meldingen + aantal ongelezen
// POST /api/inbox { ids: [..] } of { all: true } -> als gelezen markeren
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('user_notifications').select('*').eq('user_id', user.id)
        .order('created_at', { ascending: false }).limit(50)
      if (error) return res.status(200).json({ items: [], unread: 0, available: false })
      return res.status(200).json({ items: data, unread: data.filter(n => !n.read_at).length, available: true })
    }

    const body = readBody(req) || {}
    const now = new Date().toISOString()
    let query = supabase.from('user_notifications').update({ read_at: now }).eq('user_id', user.id).is('read_at', null)
    if (body.all !== true) {
      const ids = Array.isArray(body.ids) ? body.ids.filter(Number.isInteger) : []
      if (!ids.length) return res.status(400).json({ error: 'Geen meldingen gekozen' })
      query = query.in('id', ids)
    }
    const { error } = await query
    if (error) return dbError(res, error)
    return res.status(200).json({ message: 'Gelezen' })
  } catch (err) {
    return dbError(res, err)
  }
}
