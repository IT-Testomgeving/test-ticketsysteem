import { getSupabase } from './supabase.js'
import { sendMail } from './mailer.js'
import { siteUrl } from './users.js'

// Standaardvoorkeuren. 'created' (nieuwe melding) staat standaard alleen aan voor ICT/beheerders.
export const NOTIFY_KINDS = {
  assigned: 'Een ticket wordt aan mij toegewezen',
  comment: 'Nieuwe reactie op mijn ticket of een ticket van mij',
  status: 'De status van mijn melding verandert',
  created: 'Er komt een nieuwe melding binnen (alleen ICT/beheerders)'
}

export function effectivePrefs(profile) {
  const defaults = { assigned: true, comment: true, status: true, created: profile.role !== 'medewerker' }
  const saved = profile.notify && typeof profile.notify === 'object' ? profile.notify : {}
  const prefs = { ...defaults }
  for (const key of Object.keys(defaults)) {
    if (typeof saved[key] === 'boolean') prefs[key] = saved[key]
  }
  if (profile.role === 'medewerker') prefs.created = false
  return prefs
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function buildMessage(kind, ticket, actorName, extra, link) {
  const ref = `#${ticket.id} ${ticket.title}`
  let subject, intro

  switch (kind) {
    case 'assigned':
      subject = `Toegewezen aan jou: ${ref}`
      intro = `${actorName} heeft ticket ${ref} aan jou toegewezen.`
      break
    case 'comment':
      subject = `${extra.internal ? 'Interne notitie' : 'Nieuwe reactie'} op ${ref}`
      intro = `${actorName} schreef${extra.internal ? ' (interne notitie)' : ''}:\n\n${extra.body}`
      break
    case 'status':
      subject = `Status gewijzigd naar ${extra.status}: ${ref}`
      intro = `${actorName} heeft de status van ${ref} gewijzigd naar "${extra.status}".`
      break
    case 'created':
      subject = `Nieuwe melding: ${ref}`
      intro = `${actorName} heeft een nieuwe melding aangemaakt (prioriteit ${ticket.priority}).\n\n${ticket.description || ''}`.trim()
      break
    default:
      subject = `Update: ${ref}`
      intro = `Ticket ${ref} is bijgewerkt.`
  }

  const text = `${intro}\n\nBekijk het ticket: ${link}\n\n—\nICTmyday Ticketsysteem (testomgeving). Meldingen aanpassen kan onder Instellingen.`
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#101D35">
<p>${escapeHtml(intro).replace(/\n/g, '<br>')}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#D4DF00;color:#101D35;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">Ticket bekijken</a></p>
<p style="color:#64748b;font-size:12px">ICTmyday Ticketsysteem (testomgeving). Meldingen aanpassen kan onder Instellingen.</p>
</div>`

  return { subject: subject.slice(0, 200), text, html }
}

// Bepaalt wie een melding krijgt, verstuurt die en legt alles vast in het logboek.
// Fouten worden gelogd maar laten de oorspronkelijke actie nooit mislukken.
export async function notifyTicket(kind, { req, ticket, actor, extra = {} }) {
  try {
    const supabase = getSupabase()
    const { data: profiles, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, active, notify')
      .eq('active', true)
    if (error) throw error

    const byId = new Map(profiles.map(p => [p.id, p]))
    const ids = new Set()

    if (kind === 'assigned' && extra.assignedTo) ids.add(extra.assignedTo)
    if (kind === 'status' && ticket.created_by) ids.add(ticket.created_by)
    if (kind === 'comment') {
      if (ticket.created_by) ids.add(ticket.created_by)
      if (ticket.assigned_to) ids.add(ticket.assigned_to)
    }
    if (kind === 'created') {
      profiles.filter(p => p.role !== 'medewerker').forEach(p => ids.add(p.id))
    }

    ids.delete(actor.id)

    const recipients = [...ids]
      .map(id => byId.get(id))
      .filter(Boolean)
      // Interne notities nooit naar medewerkers.
      .filter(p => !(kind === 'comment' && extra.internal && p.role === 'medewerker'))
      .filter(p => effectivePrefs(p)[kind])

    if (!recipients.length) return

    const link = `${siteUrl(req)}/#ticket-${ticket.id}`
    const message = buildMessage(kind, ticket, actor.full_name || actor.email || 'Iemand', extra, link)

    const results = await Promise.allSettled(
      recipients.map(p => sendMail({ ...message, to: p.email }))
    )

    await supabase.from('notifications').insert(recipients.map((p, i) => ({
      ticket_id: ticket.id,
      recipient_id: p.id,
      email: p.email,
      kind,
      subject: message.subject,
      status: results[i].status === 'fulfilled' ? results[i].value : 'mislukt',
      error: results[i].status === 'rejected' ? String(results[i].reason?.message || results[i].reason).slice(0, 300) : null
    })))
  } catch (err) {
    console.error('E-mailmelding mislukt:', err.message)
  }
}
