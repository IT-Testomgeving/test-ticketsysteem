import { getSupabase } from './supabase.js'
import { makeIsOffDay, dueDateFor, CLOSED_STATUSES } from './sla.js'

// Haalt de extra vrije dagen op en geeft een controlefunctie terug.
export async function loadIsOffDay() {
  const { data, error } = await getSupabase().from('days_off').select('day')
  if (error) throw error
  return makeIsOffDay((data || []).map(d => String(d.day).slice(0, 10)))
}

// Na het wijzigen van vrije dagen: deadlines van open tickets opnieuw berekenen.
export async function recalculateOpenDeadlines() {
  const supabase = getSupabase()
  const isOffDay = await loadIsOffDay()
  const { data, error } = await supabase
    .from('tickets')
    .select('id, priority, created_at, status, sla_paused_minutes, due_at')
  if (error) throw error

  const open = (data || []).filter(t => !CLOSED_STATUSES.includes(t.status) && t.due_at)
  let changed = 0
  for (const t of open) {
    const due = dueDateFor(t.priority, t.created_at, { pausedMinutes: t.sla_paused_minutes, isOffDay })
    if (due && new Date(due).getTime() !== new Date(t.due_at).getTime()) {
      await supabase.from('tickets').update({ due_at: due }).eq('id', t.id)
      changed++
    }
  }
  return changed
}
