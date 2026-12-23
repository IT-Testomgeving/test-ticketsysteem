import { getSupabase } from './supabase.js'
import { notifyChange } from './realtime.js'
import { teamsConfigured, teamsBundleEmpty } from './teams.js'
import { bundleSummaries } from './bundles.js'

// Urenregel opslaan (gebruikt door "tijd toevoegen" en de timer), inclusief de
// Teams-melding als een strippenkaart daardoor onder nul gaat.
export async function createTimeEntry({ ticket, userId, value, site }) {
  const { data, error } = await getSupabase()
    .from('time_entries')
    .insert({ billable: true, ...value, ticket_id: ticket.id, user_id: userId })
    .select('*')
    .single()
  if (error) return { error }
  await notifyChange(ticket.id, 'time')

  if (teamsConfigured() && data.billable && ticket.client_id) {
    const summary = (await bundleSummaries(ticket.client_id)).get(ticket.client_id)
    if (summary && String(data.work_date).slice(0, 10) >= summary.since && summary.balance < 0 && summary.balance + data.minutes >= 0) {
      await teamsBundleEmpty({ clientId: ticket.client_id, balance: summary.balance, site })
    }
  }
  return { data }
}
