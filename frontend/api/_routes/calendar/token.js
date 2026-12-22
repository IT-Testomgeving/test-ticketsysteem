import { getSupabase, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { siteUrl } from '../../_lib/users.js'
import { hashToken, newToken } from '../../_lib/visits.js'

// GET    /api/calendar/token -> { active, created_at } (de link zelf wordt niet bewaard)
// POST   /api/calendar/token -> nieuwe persoonlijke link (de oude werkt dan niet meer)
// DELETE /api/calendar/token -> link uitzetten
export default async function handler(req, res) {
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('calendar_tokens').select('created_at').eq('user_id', user.id).maybeSingle()
      if (error) return res.status(200).json({ active: false, available: false })
      return res.status(200).json({ active: Boolean(data), created_at: data?.created_at ?? null, available: true })
    }
    if (req.method === 'DELETE') {
      const { error } = await supabase.from('calendar_tokens').delete().eq('user_id', user.id)
      if (error) return dbError(res, error)
      return res.status(200).json({ message: 'Agendalink uitgezet' })
    }
    const token = newToken()
    await supabase.from('calendar_tokens').delete().eq('user_id', user.id)
    const { error } = await supabase.from('calendar_tokens').insert({ user_id: user.id, token_hash: hashToken(token) })
    if (error) return dbError(res, error)
    const url = `${siteUrl(req)}/api/calendar/${token}.ics`
    return res.status(201).json({ url, webcal: url.replace(/^https?:/, 'webcal:') })
  } catch (err) {
    return dbError(res, err)
  }
}
