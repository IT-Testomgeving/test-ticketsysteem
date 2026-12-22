import { getSupabase } from './supabase.js'
import { makeIsOffDay, TIME_ZONE } from './sla.js'
import { loadIsOffDay } from './daysoff.js'
import { loadSlaContext, slaFields } from './contracts.js'
import { logEvents } from './events.js'
import { notifyTicket } from './notify.js'
import { checkCategory } from './categories.js'

export const FREQUENCIES = ['werkdag', 'wekelijks', 'maandelijks', 'jaarlijks']
const DAY = 24 * 60 * 60 * 1000

// Vandaag als 'YYYY-MM-DD' in Nederlandse tijd.
export function todayNL(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

const toMs = d => Date.parse(d + 'T00:00:00Z')
const toIso = ms => new Date(ms).toISOString().slice(0, 10)
const weekdayOf = ms => ((new Date(ms).getUTCDay() + 6) % 7) + 1 // 1 = maandag ... 7 = zondag
const lastDay = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()

// Eerstvolgende uitvoerdatum strikt NA 'after' (YYYY-MM-DD).
export function nextRun(task, after, isOffDay = makeIsOffDay()) {
  let ms = toMs(after)

  if (task.frequency === 'werkdag') {
    for (let i = 0; i < 400; i++) {
      ms += DAY
      if (weekdayOf(ms) <= 5 && !isOffDay(toIso(ms))) return toIso(ms)
    }
  }
  if (task.frequency === 'wekelijks') {
    for (let i = 1; i <= 7; i++) if (weekdayOf(ms + i * DAY) === task.weekday) return toIso(ms + i * DAY)
  }
  if (task.frequency === 'maandelijks') {
    const d = new Date(ms)
    for (let add = 0; add < 3; add++) {
      const y = d.getUTCFullYear(); const m = d.getUTCMonth() + add
      const yy = y + Math.floor(m / 12); const mm = m % 12
      const candidate = Date.UTC(yy, mm, Math.min(task.day_of_month, lastDay(yy, mm)))
      if (candidate > ms) return toIso(candidate)
    }
  }
  if (task.frequency === 'jaarlijks') {
    const y = new Date(ms).getUTCFullYear()
    for (let add = 0; add < 3; add++) {
      const m = task.month - 1
      const candidate = Date.UTC(y + add, m, Math.min(task.day_of_month, lastDay(y + add, m)))
      if (candidate > ms) return toIso(candidate)
    }
  }
  throw new Error('Volgende datum berekenen mislukt')
}

// Eerste uitvoerdatum vanaf (en inclusief) een datum.
export function firstRun(task, from, isOffDay) {
  return nextRun(task, toIso(toMs(from) - DAY), isOffDay)
}

export function describe(task) {
  const days = ['', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag']
  const months = ['', 'januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
  if (task.frequency === 'werkdag') return 'Elke werkdag'
  if (task.frequency === 'wekelijks') return `Elke ${days[task.weekday]}`
  if (task.frequency === 'maandelijks') return `Elke maand op de ${task.day_of_month}e`
  return `Elk jaar op ${task.day_of_month} ${months[task.month]}`
}

export async function parseTask(body, { partial = false } = {}) {
  const b = body || {}
  const out = {}
  if (!partial || 'title' in b) {
    const t = typeof b.title === 'string' ? b.title.trim() : ''
    if (!t || t.length > 200) return { error: 'Titel is verplicht' }
    out.title = t
  }
  if ('description' in b) {
    if (typeof b.description !== 'string' || b.description.length > 5000) return { error: 'Ongeldige omschrijving' }
    out.description = b.description
  }
  if ('priority' in b) {
    if (!['Laag', 'Normaal', 'Hoog', 'Kritiek'].includes(b.priority)) return { error: 'Ongeldige prioriteit' }
    out.priority = b.priority
  }
  if ('category' in b) {
    const c = await checkCategory(b.category)
    if (!c.ok) return { error: 'Onbekende categorie' }
    out.category = c.value ?? null
  }
  if ('client_id' in b) out.client_id = b.client_id ? Number(b.client_id) : null
  if ('assigned_to' in b) out.assigned_to = b.assigned_to || null
  if ('active' in b) {
    if (typeof b.active !== 'boolean') return { error: 'Ongeldige waarde' }
    out.active = b.active
  }
  if (!partial || 'frequency' in b) {
    if (!FREQUENCIES.includes(b.frequency)) return { error: 'Kies hoe vaak de taak terugkomt' }
    out.frequency = b.frequency
    out.weekday = null; out.day_of_month = null; out.month = null
    if (b.frequency === 'wekelijks') {
      if (!Number.isInteger(b.weekday) || b.weekday < 1 || b.weekday > 7) return { error: 'Kies een dag van de week' }
      out.weekday = b.weekday
    }
    if (b.frequency === 'maandelijks' || b.frequency === 'jaarlijks') {
      if (!Number.isInteger(b.day_of_month) || b.day_of_month < 1 || b.day_of_month > 31) return { error: 'Kies een dag (1-31)' }
      out.day_of_month = b.day_of_month
    }
    if (b.frequency === 'jaarlijks') {
      if (!Number.isInteger(b.month) || b.month < 1 || b.month > 12) return { error: 'Kies een maand' }
      out.month = b.month
    }
  }
  return { value: out }
}

// Maakt het ticket voor een taak aan (door de dagelijkse run of via "Nu uitvoeren").
export async function createTicketFromTask(task, { actorId = null, req = null, isOffDay } = {}) {
  const supabase = getSupabase()
  const now = new Date().toISOString()
  const ctx = await loadSlaContext(task.client_id)
  if (isOffDay) ctx.isOffDay = isOffDay

  const { data, error } = await supabase
    .from('tickets')
    .insert({
      title: task.title,
      description: task.description || '',
      priority: task.priority,
      category: task.category,
      client_id: task.client_id,
      assigned_to: task.assigned_to,
      recurring_task_id: task.id,
      ...slaFields(ctx, { client_id: task.client_id ?? null, priority: task.priority, created_at: now }),
      created_at: now,
      created_by: actorId || task.created_by,
      updated_by: actorId || task.created_by,
      updated_at: now
    })
    .select('*')
    .single()
  if (error) throw error

  await logEvents(data.id, actorId || task.created_by, [{ type: 'recurring', old_value: null, new_value: describe(task) }])
  if (req) await notifyTicket('created', { req, actor: { id: actorId || task.created_by, full_name: 'Terugkerende taak' }, ticket: data })
  return data
}

// De dagelijkse run: maakt tickets voor taken die vandaag (of eerder, gemist) aan de beurt zijn.
export async function runDueTasks({ today = todayNL(), req = null } = {}) {
  const supabase = getSupabase()
  const isOffDay = await loadIsOffDay()
  const { data: tasks, error } = await supabase.from('recurring_tasks').select('*').eq('active', true).lte('next_run', today)
  if (error) throw error

  const created = []
  for (const task of tasks || []) {
    const ticket = await createTicketFromTask(task, { req, isOffDay })
    // Gemiste dagen niet inhalen: één ticket, daarna de eerstvolgende datum na vandaag.
    await supabase.from('recurring_tasks')
      .update({ last_run: today, next_run: nextRun(task, today, isOffDay) })
      .eq('id', task.id)
    created.push(ticket.id)
  }
  return created
}

export async function logJob(job, status, detail) {
  const { error } = await getSupabase().from('job_runs').insert({ job, status, detail: String(detail || '').slice(0, 1000) })
  if (error) console.error('Taaklog opslaan mislukt:', error.message)
}
