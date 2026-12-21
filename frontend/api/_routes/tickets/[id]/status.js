import { getSupabase, readBody, parseId, methodNotAllowed, dbError, STATUSES } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { diffEvents, logEvents, getTicket } from '../../../_lib/events.js'
import { CLOSED_STATUSES, PAUSE_STATUS, businessMinutesBetween, dueDateFor } from '../../../_lib/sla.js'
import { loadIsOffDay } from '../../../_lib/daysoff.js'
import { notifyTicket } from '../../../_lib/notify.js'

// PATCH /api/tickets/:id/status  -> status van een ticket aanpassen
export default async function handler(req, res) {
  if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH'])

  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return

    const id = parseId(req.query.id)
    const status = readBody(req)?.status

    if (!id || !STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Ongeldig ID of status' })
    }

    const before = await getTicket(id)
    if (!before) return res.status(404).json({ error: 'Ticket niet gevonden' })

    const now = new Date().toISOString()
    const update = { status, updated_by: user.id, updated_at: now }

    // Oplosmoment bijhouden voor de statistieken; weer open = opnieuw meten.
    const wasClosed = CLOSED_STATUSES.includes(before.status)
    const isClosed = CLOSED_STATUSES.includes(status)
    if (isClosed && !wasClosed) update.resolved_at = now
    if (!isClosed && wasClosed) update.resolved_at = null

    // SLA-klok stilzetten tijdens "Wacht op klant" en daarna de deadline verlengen.
    if (status === PAUSE_STATUS && before.status !== PAUSE_STATUS) {
      update.sla_paused_at = now
    }
    if (before.status === PAUSE_STATUS && status !== PAUSE_STATUS && before.sla_paused_at) {
      const isOffDay = await loadIsOffDay()
      const paused = (before.sla_paused_minutes || 0) + businessMinutesBetween(before.sla_paused_at, now, isOffDay)
      update.sla_paused_minutes = paused
      update.sla_paused_at = null
      if (before.due_at) {
        update.due_at = dueDateFor(before.priority, before.created_at, { pausedMinutes: paused, isOffDay })
      }
    }

    const { error } = await getSupabase()
      .from('tickets')
      .update(update)
      .eq('id', id)

    if (error) return dbError(res, error)

    await Promise.all([
      logEvents(id, user.id, diffEvents(before, { status })),
      status !== before.status
        ? notifyTicket('status', { req, actor: user, ticket: { ...before, status }, extra: { status } })
        : null
    ])
    return res.status(200).json({ message: 'Status bijgewerkt' })
  } catch (err) {
    return dbError(res, err)
  }
}
