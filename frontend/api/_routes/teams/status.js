import { methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { teamsConfigured } from '../../_lib/teams.js'

// GET /api/teams/status -> { configured } (alleen beheerder)
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return
    return res.status(200).json({ configured: teamsConfigured() })
  } catch (err) {
    return dbError(res, err)
  }
}
