import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../_lib/supabase.js'
import { requireUser } from '../_lib/auth.js'
import { dutchHolidays } from '../_lib/sla.js'
import { recalculateOpenDeadlines } from '../_lib/daysoff.js'

// GET    /api/days-off            -> feestdagen (dit en volgend jaar) + extra vrije dagen
// POST   /api/days-off {day, label} -> extra vrije dag (beheerder)
// DELETE /api/days-off?id=..       -> extra vrije dag verwijderen (beheerder)
export default async function handler(req, res) {
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])

  try {
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const user = await requireUser(req, res)
      if (!user) return
      const { data, error } = await supabase.from('days_off').select('id, day, label').order('day', { ascending: true })
      if (error) return dbError(res, error)

      const year = new Date().getFullYear()
      const holidays = [year, year + 1].flatMap(y =>
        Object.entries(dutchHolidays(y)).map(([day, label]) => ({ day, label })))
        .sort((a, b) => a.day.localeCompare(b.day))

      return res.status(200).json({ holidays, extra: data.map(d => ({ ...d, day: String(d.day).slice(0, 10) })) })
    }

    const admin = await requireUser(req, res, { role: 'beheerder' })
    if (!admin) return

    if (req.method === 'POST') {
      const body = readBody(req)
      const day = typeof body?.day === 'string' ? body.day : ''
      const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 80) : ''
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day + 'T00:00:00Z'))) {
        return res.status(400).json({ error: 'Ongeldige datum' })
      }
      const { data: exists } = await supabase.from('days_off').select('id').eq('day', day).maybeSingle()
      if (exists) return res.status(409).json({ error: 'Deze dag staat er al in' })

      const { data, error } = await supabase.from('days_off').insert({ day, label: label || 'Vrije dag' }).select('id, day, label').single()
      if (error) return dbError(res, error)
      const updated = await recalculateOpenDeadlines()
      return res.status(201).json({ ...data, recalculated: updated })
    }

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige dag' })
    const { data, error } = await supabase.from('days_off').delete().eq('id', id).select('id')
    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Dag niet gevonden' })
    const updated = await recalculateOpenDeadlines()
    return res.status(200).json({ message: 'Verwijderd', recalculated: updated })
  } catch (err) {
    return dbError(res, err)
  }
}
