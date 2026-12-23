import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { minutesPerTicket } from '../../_lib/time.js'
import { duplicateOfMap } from '../../_lib/links.js'
import { checklistProgress } from '../../_lib/templates.js'
import { maybeCheckSla } from '../../_lib/teams.js'
import { siteUrl } from '../../_lib/users.js'
import { createTicket } from '../../_lib/ticketCreate.js'

// GET  /api/tickets  -> alle tickets ophalen
// POST /api/tickets  -> ticket aanmaken
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const supabase = getSupabase()

    if (req.method === 'GET') {
      await maybeCheckSla(siteUrl(req))
      const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .order('id', { ascending: false })

      if (error) return dbError(res, error)
      const [minutes, duplicates, checklists] = await Promise.all([minutesPerTicket(), duplicateOfMap(), checklistProgress()])
      return res.status(200).json(data.map(t => ({
        ...t,
        time_minutes: minutes.get(t.id) || 0,
        duplicate_of: duplicates.get(t.id) ?? null,
        checklist: checklists.get(t.id) || null
      })))
    }

    const body = readBody(req)
    if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })
    const result = await createTicket({ req, user, body })
    if (result.error) return res.status(result.status || 400).json({ error: result.error })
    return res.status(201).json({ id: result.id, message: 'Ticket aangemaakt' })
  } catch (err) {
    return dbError(res, err)
  }
}
