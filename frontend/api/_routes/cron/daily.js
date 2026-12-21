import { methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { runDueTasks, logJob } from '../../_lib/recurring.js'

// Dagelijkse taak (Vercel Cron, zie vercel.json). Vercel stuurt "Authorization: Bearer <CRON_SECRET>".
// Een beheerder kan hem ook handmatig starten (POST vanuit Instellingen).
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const secret = process.env.CRON_SECRET
    const header = req.headers?.authorization || ''
    const viaCron = Boolean(secret) && header === `Bearer ${secret}`

    if (!viaCron) {
      if (req.method === 'GET') {
        return res.status(401).json({ error: secret ? 'Ongeldige cron-sleutel' : 'CRON_SECRET is niet ingesteld in Vercel' })
      }
      const admin = await requireUser(req, res, { role: 'beheerder' })
      if (!admin) return
    }

    const results = {}
    try {
      const created = await runDueTasks({ req })
      results.recurring = { ok: true, created }
      await logJob('terugkerend', 'ok', created.length ? `Tickets aangemaakt: #${created.join(', #')}` : 'Niets aan de beurt')
    } catch (err) {
      results.recurring = { ok: false, error: err.message }
      await logJob('terugkerend', 'fout', err.message)
    }

    return res.status(200).json(results)
  } catch (err) {
    return dbError(res, err)
  }
}
