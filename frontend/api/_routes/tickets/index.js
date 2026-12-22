import { getSupabase, readBody, methodNotAllowed, dbError, PRIORITIES } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { logEvents } from '../../_lib/events.js'
import { checkCategory } from '../../_lib/categories.js'
import { loadSlaContext, slaFields } from '../../_lib/contracts.js'
import { notifyTicket } from '../../_lib/notify.js'
import { checkTicketClient } from '../../_lib/clients.js'
import { minutesPerTicket } from '../../_lib/time.js'
import { duplicateOfMap } from '../../_lib/links.js'
import { parseChecklist, addChecklistItems, checklistProgress } from '../../_lib/templates.js'
import { teamsCritical, maybeCheckSla } from '../../_lib/teams.js'
import { siteUrl } from '../../_lib/users.js'

// GET  /api/tickets  -> alle tickets ophalen
// POST /api/tickets  -> ticket aanmaken
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const supabase = getSupabase()

    if (req.method === 'GET') {
      await maybeCheckSla(siteUrl(req))
      const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .order('id', { ascending: false })

      if (error) return dbError(res, error)
      const [minutes, duplicates, checklists] = await Promise.all([minutesPerTicket(), duplicateOfMap(), checklistProgress()])
      return res.status(200).json(data.map(t => ({
        ...t,
        time_minutes: minutes.get(t.id) || 0,
        duplicate_of: duplicates.get(t.id) ?? null,
        checklist: checklists.get(t.id) || null
      })))
    }

    const body = readBody(req)
    if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })

    const { title, description, priority } = body
    if (user.role === 'medewerker' && priority === 'Kritiek') {
      return res.status(400).json({ error: 'Kies Hoog voor spoed; ICT kan de prioriteit verhogen' })
    }
    const category = await checkCategory(body.category)
    if (!category.ok) return res.status(400).json({ error: 'Onbekende categorie' })

    const clientCheck = await checkTicketClient(body.client_id, body.contact_id)
    if (clientCheck.error) return res.status(400).json({ error: clientCheck.error })

    if (typeof title !== 'string' || !title.trim() || title.length > 200) {
      return res.status(400).json({ error: 'Titel is verplicht' })
    }
    const checklist = parseChecklist(body.checklist)
    if (checklist.error) return res.status(400).json({ error: checklist.error })

    const now = new Date().toISOString()
    const finalPriority = PRIORITIES.includes(priority) ? priority : 'Normaal'

    const sla = slaFields(await loadSlaContext(clientCheck.value.client_id), {
      client_id: clientCheck.value.client_id ?? null, priority: finalPriority, created_at: now
    })
    const { data, error } = await supabase
      .from('tickets')
      .insert({
        title: title.trim(),
        description: typeof description === 'string' ? description.slice(0, 5000) : '',
        priority: finalPriority,
        category: category.value ?? null,
        client_id: clientCheck.value.client_id ?? null,
        contact_id: clientCheck.value.contact_id ?? null,
        ...sla,
        created_at: now,
        created_by: user.id,
        updated_by: user.id,
        updated_at: now
      })
      .select('id')
      .single()

    if (error) return dbError(res, error)

    // Checklist uit een sjabloon; mislukt dit (bijv. SQL 19 nog niet uitgevoerd), dan bestaat het ticket wel.
    try {
      await addChecklistItems(data.id, checklist.value)
    } catch (err) {
      console.error('Checklist opslaan mislukt:', err.message)
    }

    if (finalPriority === 'Kritiek') {
      await teamsCritical({ id: data.id, title: title.trim(), client_id: clientCheck.value.client_id ?? null, due_at: sla.due_at, assigned_to: null },
        { site: siteUrl(req), actorName: user.full_name || user.email })
    }

    await Promise.all([
      logEvents(data.id, user.id, [{ type: 'created', old_value: null, new_value: null }]),
      notifyTicket('created', {
        req,
        actor: user,
        ticket: { id: data.id, title: title.trim(), description: typeof description === 'string' ? description : '', priority: finalPriority, created_by: user.id }
      })
    ])
    return res.status(201).json({ id: data.id, message: 'Ticket aangemaakt' })
  } catch (err) {
    return dbError(res, err)
  }
}
