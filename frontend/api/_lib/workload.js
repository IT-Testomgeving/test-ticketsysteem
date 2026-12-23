// Afwezigheid (iedereen vult zijn eigen in) en werkdruk per collega.
import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from './supabase.js'
import { requireUser, isUuid } from './auth.js'
import { isDate } from './time.js'
import { todayNL } from './recurring.js'
import { CLOSED_STATUSES } from './sla.js'

export const ABSENCE_KINDS = ['Vakantie', 'Ziek', 'Vrij', 'Cursus', 'Anders']
const MAX_DAYS = 366
const DAY = 86400000

const toMs = d => Date.parse(d + 'T00:00:00Z')
export const addDays = (d, n) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10)
// Maandag van de week van een datum (YYYY-MM-DD).
export function mondayOf(date) {
  const weekday = (new Date(toMs(date)).getUTCDay() + 6) % 7
  return addDays(date, -weekday)
}

export function parseAbsence(body, { partial = false, current = {} } = {}) {
  const b = body || {}
  const out = {}
  for (const [key, label] of [['start_date', 'startdatum'], ['end_date', 'einddatum']]) {
    if (partial && !(key in b)) continue
    if (!isDate(b[key])) return { error: `Ongeldige ${label}` }
    out[key] = b[key]
  }
  const start = out.start_date || current.start_date
  const end = out.end_date || current.end_date
  if (end < start) return { error: 'De einddatum ligt vóór de startdatum' }
  if ((toMs(end) - toMs(start)) / DAY + 1 > MAX_DAYS) return { error: 'Een afwezigheid duurt maximaal een jaar' }
  if (!partial || 'kind' in b) {
    if (!ABSENCE_KINDS.includes(b.kind)) return { error: 'Kies een soort afwezigheid' }
    out.kind = b.kind
  }
  if ('note' in b) {
    if (b.note !== null && typeof b.note !== 'string') return { error: 'Ongeldige notitie' }
    const note = (b.note || '').trim()
    if (note.length > 200) return { error: 'Notitie is te lang (max. 200 tekens)' }
    out.note = note || null
  }
  return { value: out }
}

// Overlapt een afwezigheid met [from, to]?
export const overlaps = (a, from, to) => a.start_date <= to && a.end_date >= from

const day = v => String(v).slice(0, 10)
const normalize = a => ({ ...a, start_date: day(a.start_date), end_date: day(a.end_date) })

async function fetchAbsences(from, to) {
  const { data, error } = await getSupabase().from('user_absences').select('*')
    .lte('start_date', to).gte('end_date', from).order('start_date', { ascending: true })
  if (error) throw error
  return data.map(normalize)
}

// GET /api/absences?from&to (standaard: vanaf vandaag, 60 dagen) ; POST -> eigen afwezigheid (beheerder: ook voor anderen)
export async function absences(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return
    if (req.method === 'GET') {
      const from = req.query.from || todayNL()
      const to = req.query.to || addDays(from, 60)
      if (!isDate(from) || !isDate(to) || to < from) return res.status(400).json({ error: 'Ongeldige periode' })
      return res.status(200).json(await fetchAbsences(from, to))
    }
    const body = readBody(req)
    if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })
    const parsed = parseAbsence(body)
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    let userId = user.id
    if (body.user_id && body.user_id !== user.id) {
      if (user.role !== 'beheerder') return res.status(403).json({ error: 'Je kunt alleen je eigen afwezigheid invullen' })
      if (!isUuid(body.user_id)) return res.status(400).json({ error: 'Onbekende collega' })
      const { data: other } = await getSupabase().from('profiles').select('id').eq('id', body.user_id).maybeSingle()
      if (!other) return res.status(400).json({ error: 'Onbekende collega' })
      userId = body.user_id
    }
    const { data, error } = await getSupabase().from('user_absences')
      .insert({ ...parsed.value, user_id: userId, created_by: user.id }).select('*').single()
    if (error) return dbError(res, error)
    return res.status(201).json(normalize(data))
  } catch (err) {
    return dbError(res, err)
  }
}

// PATCH/DELETE /api/absences/:id -> eigen afwezigheid (beheerder: alle)
export async function absence(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const supabase = getSupabase()
    const { data: before } = await supabase.from('user_absences').select('*').eq('id', id).maybeSingle()
    if (!before) return res.status(404).json({ error: 'Afwezigheid niet gevonden' })
    if (before.user_id !== user.id && user.role !== 'beheerder') return res.status(403).json({ error: 'Je kunt alleen je eigen afwezigheid wijzigen' })
    if (req.method === 'DELETE') {
      const { error } = await supabase.from('user_absences').delete().eq('id', id)
      if (error) return dbError(res, error)
      return res.status(200).json({ message: 'Afwezigheid verwijderd' })
    }
    const parsed = parseAbsence(readBody(req), { partial: true, current: normalize(before) })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    const { data, error } = await supabase.from('user_absences').update(parsed.value).eq('id', id).select('*')
    if (error) return dbError(res, error)
    return res.status(200).json(normalize(data[0]))
  } catch (err) {
    return dbError(res, err)
  }
}

// GET /api/workload -> per collega: open, kritiek, SLA verlopen, uren per dag deze week, vorige week, afwezig
export async function workload(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return
    const supabase = getSupabase()
    const today = todayNL()
    const monday = mondayOf(today)
    const sunday = addDays(monday, 6)
    const lastMonday = addDays(monday, -7)
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))

    const [profiles, tickets, entries] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, role, active'),
      supabase.from('tickets').select('id, status, priority, assigned_to, due_at, sla_paused_at'),
      supabase.from('time_entries').select('user_id, work_date, minutes').gte('work_date', lastMonday).lte('work_date', sunday)
    ])
    for (const r of [profiles, tickets, entries]) if (r.error) throw r.error
    let absent = []
    try {
      absent = await fetchAbsences(monday, sunday)
    } catch (err) {
      console.error('Afwezigheid ophalen mislukt:', err.message)
    }

    const now = new Date().toISOString()
    const staff = profiles.data.filter(p => p.active && p.role !== 'medewerker')
    const open = tickets.data.filter(t => !CLOSED_STATUSES.includes(t.status))
    const people = staff.map(p => {
      const mine = open.filter(t => t.assigned_to === p.id)
      const own = entries.data.filter(e => e.user_id === p.id).map(e => ({ ...e, work_date: day(e.work_date) }))
      const perDay = days.map(d => own.filter(e => e.work_date === d).reduce((t, e) => t + e.minutes, 0))
      const myAbsences = absent.filter(a => a.user_id === p.id)
      return {
        id: p.id,
        name: p.full_name || p.email,
        open: mine.length,
        critical: mine.filter(t => t.priority === 'Kritiek').length,
        overdue: mine.filter(t => t.due_at && !t.sla_paused_at && t.due_at < now).length,
        minutes_per_day: perDay,
        minutes_week: perDay.reduce((a, b) => a + b, 0),
        minutes_last_week: own.filter(e => e.work_date < monday).reduce((t, e) => t + e.minutes, 0),
        absent_days: days.filter(d => myAbsences.some(a => overlaps(a, d, d))),
        absences: myAbsences,
        absent_today: myAbsences.some(a => overlaps(a, today, today))
      }
    }).sort((a, b) => a.name.localeCompare(b.name, 'nl'))

    return res.status(200).json({
      today,
      week: { from: monday, to: sunday, days },
      unassigned: open.filter(t => !t.assigned_to).length,
      people
    })
  } catch (err) {
    return dbError(res, err)
  }
}
