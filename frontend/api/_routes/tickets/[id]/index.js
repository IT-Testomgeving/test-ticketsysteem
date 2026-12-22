import { getSupabase, readBody, parseId, methodNotAllowed, dbError, PRIORITIES } from '../../../_lib/supabase.js'
import { requireUser, isStaff } from '../../../_lib/auth.js'
import { diffEvents, logEvents, getTicket } from '../../../_lib/events.js'
import { checkCategory } from '../../../_lib/categories.js'
import { loadSlaContext, slaFields } from '../../../_lib/contracts.js'
import { removeStoredObjects } from '../../../_lib/attachments.js'
import { notifyChange } from '../../../_lib/realtime.js'
import { checkTicketClient } from '../../../_lib/clients.js'
import { linksFor } from '../../../_lib/links.js'
import { assetsForTicket } from '../../../_lib/assets.js'
import { checklistFor } from '../../../_lib/templates.js'
import { teamsCritical } from '../../../_lib/teams.js'
import { siteUrl } from '../../../_lib/users.js'

// GET    /api/tickets/:id  -> ticket met opmerkingen en activiteit
// PATCH  /api/tickets/:id  -> ticket bewerken
// DELETE /api/tickets/:id  -> ticket verwijderen
export default async function handler(req, res) {
  if (!['GET', 'PATCH', 'DELETE'].includes(req.method)) {
    return methodNotAllowed(res, ['GET', 'PATCH', 'DELETE'])
  }

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })

    if (req.method !== 'GET' && !isStaff(user)) {
      return res.status(403).json({ error: 'Alleen ICT en beheerders kunnen tickets wijzigen of verwijderen' })
    }

    const supabase = getSupabase()

    if (req.method === 'GET') {
      const ticket = await getTicket(id)
      if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })

      const [comments, events, attachments, time] = await Promise.all([
        isStaff(user)
          ? supabase.from('ticket_comments').select('*').eq('ticket_id', id).order('created_at', { ascending: true })
          : supabase.from('ticket_comments').select('*').eq('ticket_id', id).eq('internal', false).order('created_at', { ascending: true }),
        supabase.from('ticket_events').select('*').eq('ticket_id', id).order('created_at', { ascending: true }),
        supabase.from('ticket_attachments')
          .select('id, file_name, size_bytes, mime_type, uploaded_by, created_at')
          .eq('ticket_id', id)
          .order('created_at', { ascending: true }),
        supabase.from('time_entries').select('*').eq('ticket_id', id).order('work_date', { ascending: false })
      ])

      if (comments.error) return dbError(res, comments.error)
      if (events.error) return dbError(res, events.error)
      if (attachments.error) return dbError(res, attachments.error)
      if (time.error) console.error('Uren ophalen mislukt:', time.error.message)

      return res.status(200).json({
        ticket,
        comments: comments.data,
        events: events.data,
        attachments: attachments.data,
        time_entries: (time.data || []).map(e => ({ ...e, work_date: String(e.work_date).slice(0, 10) })),
        links: await linksFor(id),
        assets: await assetsForTicket(id),
        checklist: await checklistFor(id)
      })
    }

    if (req.method === 'PATCH') {
      const body = readBody(req)
      if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })

      const { title, description, priority } = body

      if (typeof title !== 'string' || !title.trim() || title.length > 200) {
        return res.status(400).json({ error: 'Ongeldige titel' })
      }
      if (typeof description !== 'string' || description.length > 5000) {
        return res.status(400).json({ error: 'Ongeldige omschrijving' })
      }
      if (!PRIORITIES.includes(priority)) {
        return res.status(400).json({ error: 'Ongeldige prioriteit' })
      }

      const category = await checkCategory(body.category)
      if (!category.ok) return res.status(400).json({ error: 'Onbekende categorie' })

      const before = await getTicket(id)
      if (!before) return res.status(404).json({ error: 'Ticket niet gevonden' })

      const changes = { title: title.trim(), description, priority }
      if (category.value !== undefined) changes.category = category.value

      const clientCheck = await checkTicketClient(body.client_id, body.contact_id, before)
      if (clientCheck.error) return res.status(400).json({ error: clientCheck.error })
      Object.assign(changes, clientCheck.value)

      // Andere prioriteit of klant: deadlines opnieuw (contract van de klant).
      const extra = {}
      const finalClient = 'client_id' in changes ? changes.client_id : before.client_id ?? null
      if (priority !== before.priority || finalClient !== (before.client_id ?? null) || !before.due_at) {
        Object.assign(extra, slaFields(await loadSlaContext(finalClient), {
          client_id: finalClient,
          priority,
          created_at: before.created_at,
          sla_paused_minutes: before.sla_paused_minutes
        }))
      }

      const { error } = await supabase
        .from('tickets')
        .update({ ...changes, ...extra, updated_by: user.id, updated_at: new Date().toISOString() })
        .eq('id', id)

      if (error) return dbError(res, error)

      await logEvents(id, user.id, diffEvents(before, changes))
      if (priority === 'Kritiek' && before.priority !== 'Kritiek') {
        await teamsCritical({ ...before, ...changes, ...extra }, { site: siteUrl(req), actorName: user.full_name || user.email, raised: true })
      }
      return res.status(200).json({ message: 'Ticket bijgewerkt' })
    }

    // Bestanden van bijlagen ook uit de opslag halen (de regels verdwijnen via cascade).
    const { data: files } = await supabase
      .from('ticket_attachments')
      .select('storage_path')
      .eq('ticket_id', id)

    const { data, error } = await supabase
      .from('tickets')
      .delete()
      .eq('id', id)
      .select('id')

    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })

    await Promise.all([
      removeStoredObjects((files || []).map(f => f.storage_path)),
      notifyChange(id, 'deleted')
    ])
    return res.status(200).json({ message: 'Ticket verwijderd' })
  } catch (err) {
    return dbError(res, err)
  }
}
