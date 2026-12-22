import { getSupabase } from './supabase.js'
import { makeIsOffDay, CLOSED_STATUSES } from './sla.js'
import { loadSlaContext, slaFields } from './contracts.js'

// Haalt de extra vrije dagen op en geeft een controlefunctie terug.
export async function loadIsOffDay() {
  const { data, error } = await getSupabase().from('days_off').select('day')
  if (error) throw error
  return makeIsOffDay((data || []).map(d => String(d.day).slice(0, 10)))
}

const sameMoment = (a, b) => (a ? new Date(a).getTime() : null) === (b ? new Date(b).getTime() : null)

// Na het wijzigen van vrije dagen of een contract: deadlines van open tickets opnieuw
// berekenen (optioneel alleen voor één klant).
export async function recalculateOpenDeadlines(clientId) {
  const supabase = getSupabase()
  const ctx = await loadSlaContext(clientId)
  let query = supabase.from('tickets').select('*')
  if (clientId) query = query.eq('client_id', clientId)
  const { data, error } = await query
  if (error) throw error

  const open = (data || []).filter(t => !CLOSED_STATUSES.includes(t.status) && t.due_at)
  let changed = 0
  for (const t of open) {
    const fields = slaFields(ctx, t)
    const update = {}
    for (const [key, value] of Object.entries(fields)) {
      if (key === 'contract_id' ? (t.contract_id ?? null) !== value : !sameMoment(t[key], value)) update[key] = value
    }
    if (Object.keys(update).length) {
      await supabase.from('tickets').update(update).eq('id', t.id)
      changed++
    }
  }
  return changed
}
