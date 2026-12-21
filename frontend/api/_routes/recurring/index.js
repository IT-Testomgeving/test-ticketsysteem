import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseTask, firstRun, todayNL, describe } from '../../_lib/recurring.js'
import { loadIsOffDay } from '../../_lib/daysoff.js'

// GET  /api/recurring -> terugkerende taken
// POST /api/recurring -> taak toevoegen
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('recurring_tasks').select('*').order('title', { ascending: true })
      if (error) return dbError(res, error)
      return res.status(200).json(data.map(t => ({
        ...t,
        next_run: String(t.next_run).slice(0, 10),
        last_run: t.last_run ? String(t.last_run).slice(0, 10) : null,
        schedule: describe(t)
      })))
    }

    const parsed = await parseTask(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const next = firstRun(parsed.value, todayNL(), await loadIsOffDay())
    const { data, error } = await supabase
      .from('recurring_tasks')
      .insert({ priority: 'Normaal', description: '', active: true, ...parsed.value, next_run: next, created_by: user.id })
      .select('*')
      .single()
    if (error) return dbError(res, error)
    return res.status(201).json({ ...data, schedule: describe(data) })
  } catch (err) {
    return dbError(res, err)
  }
}
