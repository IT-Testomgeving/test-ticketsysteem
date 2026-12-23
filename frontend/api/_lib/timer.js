import { getSupabase } from './supabase.js'
import { getTicket } from './events.js'
import { createTimeEntry } from './timeEntry.js'
import { dateNL } from './contracts.js'

export const MAX_MINUTES = 1440

export async function currentTimer(userId) {
  const { data, error } = await getSupabase().from('timers').select('*').eq('user_id', userId).maybeSingle()
  if (error) return { error }
  return { data: data || null }
}

// Stopt de timer en maakt er een urenregel van (minimaal 1, maximaal 1440 minuten).
export async function stopTimer({ userId, timer, description, billable = true, site, now = Date.now() }) {
  const minutes = Math.min(MAX_MINUTES, Math.max(1, Math.ceil((now - Date.parse(timer.started_at)) / 60000)))
  await getSupabase().from('timers').delete().eq('user_id', userId)
  const ticket = await getTicket(timer.ticket_id)
  if (!ticket) return { entry: null, minutes }
  const value = { work_date: dateNL(timer.started_at), minutes, billable, description: description || 'Timer' }
  const { data, error } = await createTimeEntry({ ticket, userId, value, site })
  if (error) throw error
  return { entry: data, minutes, capped: minutes === MAX_MINUTES }
}
