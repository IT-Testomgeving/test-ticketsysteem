import { requireUser } from './_lib/auth.js'
import { dbError, methodNotAllowed } from './_lib/supabase.js'

// GET /api/me -> profiel van de ingelogde gebruiker
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    return res.status(200).json(user)
  } catch (err) {
    return dbError(res, err)
  }
}
