import { methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { teamsConfigured, postToTeams, card } from '../../_lib/teams.js'
import { siteUrl } from '../../_lib/users.js'

// POST /api/teams/test -> testbericht naar het Teams-kanaal (alleen beheerder)
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return
    if (!teamsConfigured()) return res.status(400).json({ error: 'TEAMS_WEBHOOK_URL is niet ingesteld in Vercel' })
    try {
      await postToTeams(card({ title: '✅ Testbericht van het ticketsysteem', text: `Verstuurd door ${admin.full_name || admin.email}. De koppeling met Teams werkt.`, tone: 'goed', url: siteUrl(req) }))
    } catch (err) {
      return res.status(502).json({ error: `Versturen mislukt: ${err.message}` })
    }
    return res.status(200).json({ message: 'Testbericht verstuurd' })
  } catch (err) {
    return dbError(res, err)
  }
}
