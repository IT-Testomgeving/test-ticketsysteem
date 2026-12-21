import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseTask, firstRun, todayNL } from '../../_lib/recurring.js'
import { loadIsOffDay } from '../../_lib/daysoff.js'

// PATCH  /api/recurring/:id -> taak wijzigen (ook aan/uit)
// DELETE /api/recurring/:id -> taak verwijderen (eerder aangemaakte tickets blijven)
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige taak' })

    const supabase = getSupabase()
    const { data: task } = await supabase.from('recurring_tasks').select('*').eq('id', id).maybeSingle()
    if (!task) return res.status(404).json({ error: 'Taak niet gevonden' })

    if (req.method === 'DELETE') {
      const { error } = await supabase.from('recurring_tasks').delete().eq('id', id)
      if (error) return dbError(res, error)
      return res.status(200).json({ message: 'Taak verwijderd' })
    }

    const parsed = await parseTask(readBody(req), { partial: true })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (!Object.keys(parsed.value).length) return res.status(400).json({ error: 'Niets om te wijzigen' })

    const update = { ...parsed.value }
    // Nieuw schema of weer aangezet: volgende datum opnieuw bepalen vanaf vandaag.
    if ('frequency' in update || (update.active === true && !task.active)) {
      update.next_run = firstRun({ ...task, ...update }, todayNL(), await loadIsOffDay())
    }
    const { error } = await supabase.from('recurring_tasks').update(update).eq('id', id)
    if (error) return dbError(res, error)
    return res.status(200).json({ message: 'Taak bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
