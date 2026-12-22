import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { getTicket } from '../../../_lib/events.js'
import { parseEntry } from '../../../_lib/time.js'
import { notifyChange } from '../../../_lib/realtime.js'
import { teamsConfigured, teamsBundleEmpty } from '../../../_lib/teams.js'
import { bundleSummaries } from '../../../_lib/bundles.js'
import { siteUrl } from '../../../_lib/users.js'

// POST /api/tickets/:id/time { work_date, minutes, description?, billable? }
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })

    const parsed = parseEntry(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const ticket = await getTicket(id)
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })

    const { data, error } = await getSupabase()
      .from('time_entries')
      .insert({ billable: true, ...parsed.value, ticket_id: id, user_id: user.id })
      .select('*')
      .single()

    if (error) return dbError(res, error)
    await notifyChange(id, 'time')

    // Strippenkaart gaat hierdoor onder nul? Dan een Teams-bericht.
    if (teamsConfigured() && data.billable && ticket.client_id) {
      const summary = (await bundleSummaries(ticket.client_id)).get(ticket.client_id)
      if (summary && String(data.work_date).slice(0, 10) >= summary.since && summary.balance < 0 && summary.balance + data.minutes >= 0) {
        await teamsBundleEmpty({ clientId: ticket.client_id, balance: summary.balance, site: siteUrl(req) })
      }
    }
    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
