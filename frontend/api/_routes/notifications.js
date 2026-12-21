import { requireUser } from '../_lib/auth.js'
import { getSupabase, dbError, methodNotAllowed } from '../_lib/supabase.js'
import { mailConfig } from '../_lib/mailer.js'

// GET /api/notifications -> status van de verzendmethode + laatste 50 meldingen (alleen beheerder)
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return

    const { data, error } = await getSupabase()
      .from('notifications')
      .select('id, ticket_id, email, kind, subject, status, error, created_at')
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) return dbError(res, error)

    const { provider, from, ready, missing } = mailConfig()
    return res.status(200).json({ config: { provider, from, ready, missing }, items: data })
  } catch (err) {
    return dbError(res, err)
  }
}
