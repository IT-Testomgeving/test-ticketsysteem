import { methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { teamsConfigured, sendDailySummary } from '../../_lib/teams.js'
import { siteUrl } from '../../_lib/users.js'

// POST /api/teams/summary -> ochtendsamenvatting nu versturen, ook buiten werkdagen (alleen beheerder)
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return
    if (!teamsConfigured()) return res.status(400).json({ error: 'TEAMS_WEBHOOK_URL is niet ingesteld in Vercel' })
    try {
      return res.status(200).json(await sendDailySummary({ site: siteUrl(req), force: true }))
    } catch (err) {
      return res.status(502).json({ error: `Versturen mislukt: ${err.message}` })
    }
  } catch (err) {
    return dbError(res, err)
  }
}
