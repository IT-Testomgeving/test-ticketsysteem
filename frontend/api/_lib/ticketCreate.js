import { getSupabase, PRIORITIES } from './supabase.js'
import { logEvents } from './events.js'
import { checkCategory } from './categories.js'
import { loadSlaContext, slaFields } from './contracts.js'
import { notifyTicket } from './notify.js'
import { checkTicketClient } from './clients.js'
import { parseChecklist, addChecklistItems } from './templates.js'
import { teamsCritical } from './teams.js'
import { siteUrl } from './users.js'

// Ticket aanmaken (gebruikt door POST /api/tickets en door projecten).
// extra: vaste velden die de aanroeper al heeft gecontroleerd, zoals project_id en phase_id.
export async function createTicket({ req, user, body, extra = {} }) {
  const supabase = getSupabase()
  const { title, description, priority } = body
  if (user.role === 'medewerker' && priority === 'Kritiek') {
    return { error: 'Kies Hoog voor spoed; ICT kan de prioriteit verhogen' }
  }
  const category = await checkCategory(body.category)
  if (!category.ok) return { error: 'Onbekende categorie' }

  const clientCheck = await checkTicketClient(body.client_id, body.contact_id)
  if (clientCheck.error) return { error: clientCheck.error }

  if (typeof title !== 'string' || !title.trim() || title.length > 200) {
    return { error: 'Titel is verplicht' }
  }
  const checklist = parseChecklist(body.checklist)
  if (checklist.error) return { error: checklist.error }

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
      updated_at: now,
      ...extra
    })
    .select('id')
    .single()

  if (error) throw error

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
  return { id: data.id }
}
