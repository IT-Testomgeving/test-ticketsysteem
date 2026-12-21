import { getSupabase, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'

// GET /api/cron/log -> laatste runs van de dagelijkse taak (beheerder)
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return
    const { data, error } = await getSupabase().from('job_runs').select('*').order('ran_at', { ascending: false }).limit(30)
    if (error) return dbError(res, error)
    return res.status(200).json({ items: data, cron_secret_set: Boolean(process.env.CRON_SECRET) })
  } catch (err) {
    return dbError(res, err)
  }
}
