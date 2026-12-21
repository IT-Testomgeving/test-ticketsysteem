import { getSupabase, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { isDate } from '../../_lib/time.js'

// GET /api/time?from=YYYY-MM-DD&to=YYYY-MM-DD -> urenregels in een periode,
// met ticketgegevens (titel, klant, categorie) voor overzichten en export.
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const { from, to } = req.query || {}
    if (!isDate(from) || !isDate(to) || from > to) return res.status(400).json({ error: 'Ongeldige periode' })

    const supabase = getSupabase()
    const { data: entries, error } = await supabase
      .from('time_entries')
      .select('*')
      .gte('work_date', from)
      .lte('work_date', to)
      .order('work_date', { ascending: true })
    if (error) return dbError(res, error)

    const ids = [...new Set(entries.map(e => e.ticket_id))]
    let tickets = []
    if (ids.length) {
      const result = await supabase.from('tickets').select('id, title, client_id, category').in('id', ids)
      if (result.error) return dbError(res, result.error)
      tickets = result.data
    }
    const byId = new Map(tickets.map(t => [t.id, t]))

    return res.status(200).json(entries.map(e => ({
      ...e,
      work_date: String(e.work_date).slice(0, 10),
      ticket_title: byId.get(e.ticket_id)?.title || null,
      client_id: byId.get(e.ticket_id)?.client_id ?? null,
      category: byId.get(e.ticket_id)?.category ?? null
    })))
  } catch (err) {
    return dbError(res, err)
  }
}
