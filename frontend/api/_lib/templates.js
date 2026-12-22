import { getSupabase, PRIORITIES } from './supabase.js'
import { checkCategory } from './categories.js'

export const TEMPLATE_TYPES = ['ticket', 'notitie']
export const MAX_CHECKLIST = 50

// Lijst met checklistregels controleren: tekst, max. 300 tekens, max. 50 regels.
export function parseChecklist(value) {
  if (value === undefined || value === null) return { value: [] }
  if (!Array.isArray(value)) return { error: 'Checklist moet een lijst zijn' }
  const items = []
  for (const raw of value) {
    if (typeof raw !== 'string') return { error: 'Ongeldige checklistregel' }
    const text = raw.trim()
    if (!text) continue
    if (text.length > 300) return { error: 'Checklistregel is te lang (max. 300 tekens)' }
    items.push(text)
  }
  if (items.length > MAX_CHECKLIST) return { error: `Maximaal ${MAX_CHECKLIST} checklistregels` }
  return { value: items }
}

export async function parseTemplate(body, { partial = false, current = {} } = {}) {
  const b = body || {}
  const out = {}
  const has = key => !partial || key in b
  if (has('type')) {
    if (partial && current.type && b.type !== current.type) return { error: 'Het soort sjabloon kan niet veranderen' }
    if (!TEMPLATE_TYPES.includes(b.type)) return { error: 'Ongeldig soort sjabloon' }
    out.type = b.type
  }
  const type = out.type || current.type
  if (has('name')) {
    const name = typeof b.name === 'string' ? b.name.trim() : ''
    if (!name || name.length > 80) return { error: 'Naam is verplicht (max. 80 tekens)' }
    out.name = name
  }
  if ('title' in b || (!partial && type === 'ticket')) {
    const title = typeof b.title === 'string' ? b.title.trim() : ''
    if (type === 'ticket' && !title) return { error: 'Titel van het ticket is verplicht' }
    if (title.length > 200) return { error: 'Titel is te lang (max. 200 tekens)' }
    out.title = title || null
  }
  if (has('body')) {
    if (b.body !== undefined && b.body !== null && typeof b.body !== 'string') return { error: 'Ongeldige tekst' }
    const text = (b.body || '').trim()
    if (text.length > 5000) return { error: 'Tekst is te lang (max. 5000 tekens)' }
    if (type === 'notitie' && !text) return { error: 'Tekst is verplicht' }
    out.body = text
  }
  if ('priority' in b) {
    if (b.priority !== null && b.priority !== '' && !PRIORITIES.includes(b.priority)) return { error: 'Ongeldige prioriteit' }
    out.priority = b.priority || null
  }
  if ('category' in b) {
    const c = await checkCategory(b.category || null)
    if (!c.ok) return { error: 'Onbekende categorie' }
    out.category = c.value ?? null
  }
  if ('checklist' in b) {
    const c = parseChecklist(b.checklist)
    if (c.error) return c
    out.checklist = c.value
  }
  return { value: out }
}

export async function nameTaken(type, name, exceptId) {
  const { data } = await getSupabase().from('templates').select('id, name').eq('type', type)
  return (data || []).some(t => t.id !== exceptId && t.name.toLowerCase() === name.toLowerCase())
}

// Checklistregels aan een ticket toevoegen (achteraan).
export async function addChecklistItems(ticketId, texts) {
  if (!texts.length) return []
  const supabase = getSupabase()
  const { data: existing } = await supabase.from('ticket_checklist_items').select('position').eq('ticket_id', ticketId)
  const start = (existing || []).reduce((max, i) => Math.max(max, i.position + 1), 0)
  const { data, error } = await supabase.from('ticket_checklist_items')
    .insert(texts.map((text, i) => ({ ticket_id: ticketId, text, position: start + i })))
    .select('*')
  if (error) throw error
  return data
}

export async function checklistFor(ticketId) {
  const { data, error } = await getSupabase().from('ticket_checklist_items').select('*').eq('ticket_id', ticketId)
    .order('position', { ascending: true })
  if (error) {
    console.error('Checklist ophalen mislukt:', error.message)
    return []
  }
  return data
}

// Voortgang per ticket voor de ticketlijst: Map id -> { done, total }.
export async function checklistProgress() {
  const { data, error } = await getSupabase().from('ticket_checklist_items').select('ticket_id, done')
  const map = new Map()
  if (error) return map
  for (const i of data || []) {
    const p = map.get(i.ticket_id) || { done: 0, total: 0 }
    p.total++
    if (i.done) p.done++
    map.set(i.ticket_id, p)
  }
  return map
}
