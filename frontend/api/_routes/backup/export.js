import { methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { exportAll, backupConfig } from '../../_lib/backup.js'

// GET /api/backup/export -> volledige export als JSON-download (alleen beheerder)
// GET /api/backup/export?status=1 -> alleen of de GitHub-back-up is ingesteld
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return
    if (req.query?.status) return res.status(200).json(backupConfig())

    const backup = await exportAll()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Disposition', `attachment; filename="ticketsysteem-${backup.meta.date}.json"`)
    return res.status(200).json(backup)
  } catch (err) {
    return dbError(res, err)
  }
}
