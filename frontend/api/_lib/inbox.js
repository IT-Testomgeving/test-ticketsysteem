import { getSupabase } from './supabase.js'
import { STAFF_ROLES } from './auth.js'

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Wie wordt er met @ genoemd? Herkent "@Volledige Naam" en "@e-mailnaam" (deel vóór de @),
// hoofdletterongevoelig, alleen actieve ICT-collega's.
export function findMentions(text, profiles) {
  const found = new Set()
  for (const p of profiles) {
    if (p.active === false || !STAFF_ROLES.includes(p.role)) continue
    const names = [p.full_name, p.email?.split('@')[0]].filter(Boolean)
    for (const name of names) {
      const re = new RegExp(`(^|[^\\w@])@${escapeRe(name)}(?![\\wÀ-ÿ])`, 'i')
      if (re.test(text)) found.add(p.id)
    }
  }
  return [...found]
}

// Melding(en) opslaan; fouten (bijv. tabel nog niet aangemaakt) laten de actie niet mislukken.
export async function addNotifications(rows) {
  if (!rows.length) return
  const { error } = await getSupabase().from('user_notifications').insert(rows)
  if (error) console.error('Melding opslaan mislukt:', error.message)
}

export async function notifyMentions({ text, ticket, actor }) {
  const { data: profiles } = await getSupabase().from('profiles').select('id, full_name, email, role, active')
  const ids = findMentions(text, profiles || []).filter(id => id !== actor.id)
  const who = actor.full_name || actor.email
  const snippet = text.length > 120 ? `${text.slice(0, 117)}...` : text
  await addNotifications(ids.map(userId => ({
    user_id: userId, ticket_id: ticket.id, kind: 'vermelding', actor_id: actor.id,
    text: `${who} noemde je in #${ticket.id} ${ticket.title}: ${snippet}`.slice(0, 300)
  })))
  return ids
}

export async function notifyAssigned({ ticket, assignedTo, actor }) {
  if (!assignedTo || assignedTo === actor.id) return
  await addNotifications([{
    user_id: assignedTo, ticket_id: ticket.id, kind: 'toegewezen', actor_id: actor.id,
    text: `${actor.full_name || actor.email} wees #${ticket.id} ${ticket.title} aan je toe`.slice(0, 300)
  }])
}
