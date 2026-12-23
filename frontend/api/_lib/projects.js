// Projecten: grotere klussen met fasen, een deadline, een urenbudget en gewone tickets als deeltaken.
import { getSupabase, readBody, parseId, methodNotAllowed, dbError, PRIORITIES } from './supabase.js'
import { requireUser, isUuid } from './auth.js'
import { isDate } from './time.js'
import { CLOSED_STATUSES } from './sla.js'
import { logEvents } from './events.js'
import { createTicket } from './ticketCreate.js'

export const PROJECT_STATUSES = ['Gepland', 'Actief', 'On hold', 'Afgerond']
const MAX_PHASES = 20
const MAX_TASKS = 50

function text(b, key, label, max, out, { required = false } = {}) {
  if (!(key in b) && !required) return null
  const raw = b[key]
  if (raw === undefined || raw === null || raw === '') {
    if (required) return `${label} is verplicht`
    out[key] = null
    return null
  }
  if (typeof raw !== 'string') return `Ongeldige waarde voor ${label.toLowerCase()}`
  const v = raw.trim()
  if (!v && required) return `${label} is verplicht`
  if (v.length > max) return `${label} is te lang (max. ${max} tekens)`
  out[key] = v || null
  return null
}

function date(b, key, label, out) {
  if (!(key in b)) return null
  if (b[key] === null || b[key] === '') { out[key] = null; return null }
  if (!isDate(b[key])) return `Ongeldige ${label}`
  out[key] = b[key]
  return null
}

export function parseBudget(value) {
  if (value === null || value === '' || value === undefined) return { value: null }
  const n = Number(String(value).replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0 || n > 100000) return { error: 'Budget moet tussen 0 en 100.000 uur liggen' }
  return { value: Math.round(n * 100) / 100 }
}

export function parseProject(body, { partial = false } = {}) {
  const b = body || {}
  const out = {}
  for (const err of [
    text(b, 'name', 'Naam', 120, out, { required: !partial || 'name' in b }),
    text(b, 'description', 'Omschrijving', 5000, out),
    date(b, 'start_date', 'startdatum', out),
    date(b, 'due_date', 'deadline', out)
  ]) if (err) return { error: err }
  if ('status' in b || !partial) {
    const status = b.status ?? 'Gepland'
    if (!PROJECT_STATUSES.includes(status)) return { error: 'Ongeldige projectstatus' }
    out.status = status
  }
  if ('budget_hours' in b) {
    const budget = parseBudget(b.budget_hours)
    if (budget.error) return budget
    out.budget_hours = budget.value
  }
  if ('client_id' in b) {
    if (b.client_id === null || b.client_id === '') out.client_id = null
    else {
      const id = parseId(b.client_id)
      if (!id) return { error: 'Ongeldige klant' }
      out.client_id = id
    }
  }
  if ('owner_id' in b) out.owner_id = b.owner_id || null
  const start = out.start_date, due = out.due_date
  if (start && due && due < start) return { error: 'De deadline ligt vóór de startdatum' }
  return { value: out }
}

// Sjabloon: fasen met taken. [{ name, tasks: [{ title, priority }] }]
export function parseTemplatePhases(value) {
  if (!Array.isArray(value)) return { error: 'Fasen moeten een lijst zijn' }
  if (value.length > MAX_PHASES) return { error: `Maximaal ${MAX_PHASES} fasen` }
  const phases = []
  let total = 0
  for (const raw of value) {
    const name = typeof raw?.name === 'string' ? raw.name.trim() : ''
    if (!name || name.length > 80) return { error: 'Elke fase heeft een naam (max. 80 tekens)' }
    const tasks = []
    for (const t of Array.isArray(raw.tasks) ? raw.tasks : []) {
      const title = typeof t === 'string' ? t.trim() : typeof t?.title === 'string' ? t.title.trim() : ''
      if (!title) continue
      if (title.length > 200) return { error: 'Taaktitel is te lang (max. 200 tekens)' }
      const priority = typeof t === 'object' && PRIORITIES.includes(t.priority) ? t.priority : 'Normaal'
      tasks.push({ title, priority })
    }
    total += tasks.length
    phases.push({ name, tasks })
  }
  if (total > MAX_TASKS) return { error: `Maximaal ${MAX_TASKS} taken in een sjabloon` }
  return { value: phases }
}

export function parseProjectTemplate(body, { partial = false } = {}) {
  const b = body || {}
  const out = {}
  for (const err of [
    text(b, 'name', 'Naam', 80, out, { required: !partial || 'name' in b }),
    text(b, 'description', 'Omschrijving', 2000, out)
  ]) if (err) return { error: err }
  if ('budget_hours' in b) {
    const budget = parseBudget(b.budget_hours)
    if (budget.error) return budget
    out.budget_hours = budget.value
  }
  if ('phases' in b || !partial) {
    const phases = parseTemplatePhases(b.phases ?? [])
    if (phases.error) return phases
    out.phases = phases.value
  }
  return { value: out }
}

// Budgetstand: ok, bijna (vanaf 80%) of over (boven 100%).
export function budgetState(budgetHours, minutes) {
  if (!budgetHours) return null
  const used = minutes / 60 / budgetHours
  return used > 1 ? 'over' : used >= 0.8 ? 'bijna' : 'ok'
}

async function checkOwner(ownerId) {
  if (!ownerId) return true
  if (!isUuid(ownerId)) return false
  const { data } = await getSupabase().from('profiles').select('id, active').eq('id', ownerId).maybeSingle()
  return Boolean(data?.active)
}

async function checkClient(clientId) {
  if (!clientId) return true
  const { data } = await getSupabase().from('clients').select('id').eq('id', clientId).maybeSingle()
  return Boolean(data)
}

// Cijfers per project: tickets, open, uren.
async function projectStats(projectIds) {
  const stats = new Map(projectIds.map(id => [id, { tickets: 0, open: 0, minutes: 0 }]))
  if (!projectIds.length) return stats
  const supabase = getSupabase()
  const { data: tickets, error } = await supabase.from('tickets').select('id, project_id, status').in('project_id', projectIds)
  if (error) throw error
  const ticketProject = new Map()
  for (const t of tickets) {
    const s = stats.get(t.project_id)
    s.tickets++
    if (!CLOSED_STATUSES.includes(t.status)) s.open++
    ticketProject.set(t.id, t.project_id)
  }
  if (ticketProject.size) {
    const { data: entries, error: timeError } = await supabase.from('time_entries').select('ticket_id, minutes').in('ticket_id', [...ticketProject.keys()])
    if (timeError) throw timeError
    for (const e of entries) stats.get(ticketProject.get(e.ticket_id)).minutes += e.minutes
  }
  return stats
}

function withStats(project, s) {
  const done = s.tickets - s.open
  return {
    ...project,
    ticket_count: s.tickets,
    open_count: s.open,
    minutes: s.minutes,
    progress: s.tickets ? Math.round((done / s.tickets) * 100) : 0,
    budget_state: budgetState(Number(project.budget_hours) || 0, s.minutes)
  }
}

// Fasen en taken uit een sjabloon aanmaken.
async function applyTemplate({ req, user, project, template }) {
  const supabase = getSupabase()
  for (const [i, phase] of template.phases.entries()) {
    const { data: row, error } = await supabase.from('project_phases')
      .insert({ project_id: project.id, name: phase.name, position: i }).select('*').single()
    if (error) throw error
    for (const task of phase.tasks) {
      const result = await createTicket({
        req, user,
        body: { title: task.title, priority: task.priority, client_id: project.client_id, description: '' },
        extra: { project_id: project.id, phase_id: row.id }
      })
      if (result.error) throw new Error(result.error)
    }
  }
}

// GET /api/projects -> alle projecten met cijfers; POST -> nieuw project (optioneel uit sjabloon)
export async function projects(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('projects').select('*').order('created_at', { ascending: false })
      if (error) return dbError(res, error)
      const stats = await projectStats(data.map(p => p.id))
      return res.status(200).json(data.map(p => withStats(p, stats.get(p.id))))
    }

    const body = readBody(req)
    if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })
    const parsed = parseProject(body)
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (!(await checkClient(parsed.value.client_id))) return res.status(400).json({ error: 'Klant niet gevonden' })
    if (!(await checkOwner(parsed.value.owner_id))) return res.status(400).json({ error: 'Onbekende projectleider' })

    let template = null
    if (body.template_id) {
      const templateId = parseId(body.template_id)
      if (!templateId) return res.status(400).json({ error: 'Ongeldig sjabloon' })
      const { data, error } = await supabase.from('project_templates').select('*').eq('id', templateId).maybeSingle()
      if (error) return dbError(res, error)
      if (!data) return res.status(400).json({ error: 'Sjabloon niet gevonden' })
      template = data
    }

    const value = { ...parsed.value }
    if (template && value.budget_hours == null && template.budget_hours) value.budget_hours = template.budget_hours
    if (template && !value.description && template.description) value.description = template.description
    const { data: project, error } = await supabase.from('projects')
      .insert({ ...value, created_by: user.id }).select('*').single()
    if (error) return dbError(res, error)
    if (template) await applyTemplate({ req, user, project, template })
    return res.status(201).json(project)
  } catch (err) {
    return dbError(res, err)
  }
}

export async function loadProject(id) {
  const supabase = getSupabase()
  const { data: project, error } = await supabase.from('projects').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!project) return null
  const [phases, tickets, stats] = await Promise.all([
    supabase.from('project_phases').select('*').eq('project_id', id).order('position', { ascending: true }),
    supabase.from('tickets').select('id, title, status, priority, assigned_to, phase_id, due_at, client_id').eq('project_id', id).order('id', { ascending: true }),
    projectStats([id])
  ])
  if (phases.error) throw phases.error
  if (tickets.error) throw tickets.error
  return {
    ...withStats(project, stats.get(id)),
    phases: phases.data.map(ph => {
      const own = tickets.data.filter(t => t.phase_id === ph.id)
      const open = own.filter(t => !CLOSED_STATUSES.includes(t.status)).length
      return { ...ph, ticket_count: own.length, open_count: open, complete: ph.done || (own.length > 0 && open === 0) }
    }),
    tickets: tickets.data
  }
}

// GET/PATCH/DELETE /api/projects/:id
export async function project(req, res) {
  if (!['GET', 'PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const data = await loadProject(id)
      if (!data) return res.status(404).json({ error: 'Project niet gevonden' })
      return res.status(200).json(data)
    }

    if (req.method === 'DELETE') {
      // Tickets blijven bestaan; ze horen daarna bij geen project meer (on delete set null).
      const { data, error } = await supabase.from('projects').delete().eq('id', id).select('id')
      if (error) return dbError(res, error)
      if (!data.length) return res.status(404).json({ error: 'Project niet gevonden' })
      return res.status(200).json({ message: 'Project verwijderd' })
    }

    const body = readBody(req)
    if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })
    const { data: before } = await supabase.from('projects').select('*').eq('id', id).maybeSingle()
    if (!before) return res.status(404).json({ error: 'Project niet gevonden' })
    const parsed = parseProject({ start_date: before.start_date, due_date: before.due_date, ...body }, { partial: true })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if ('client_id' in parsed.value && !(await checkClient(parsed.value.client_id))) return res.status(400).json({ error: 'Klant niet gevonden' })
    if ('owner_id' in parsed.value && !(await checkOwner(parsed.value.owner_id))) return res.status(400).json({ error: 'Onbekende projectleider' })
    const { error } = await supabase.from('projects').update({ ...parsed.value, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) return dbError(res, error)
    return res.status(200).json(await loadProject(id))
  } catch (err) {
    return dbError(res, err)
  }
}

// POST /api/projects/:id/phases -> fase toevoegen
export async function projectPhases(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const supabase = getSupabase()
    const { data: proj } = await supabase.from('projects').select('id').eq('id', id).maybeSingle()
    if (!proj) return res.status(404).json({ error: 'Project niet gevonden' })
    const out = {}
    const err = text(readBody(req) || {}, 'name', 'Naam', 80, out, { required: true }) || date(readBody(req) || {}, 'due_date', 'deadline', out)
    if (err) return res.status(400).json({ error: err })
    const { data: existing } = await supabase.from('project_phases').select('position').eq('project_id', id)
    if ((existing || []).length >= MAX_PHASES) return res.status(400).json({ error: `Maximaal ${MAX_PHASES} fasen` })
    const position = (existing || []).reduce((max, p) => Math.max(max, p.position + 1), 0)
    const { error } = await supabase.from('project_phases').insert({ ...out, project_id: id, position })
    if (error) return dbError(res, error)
    return res.status(201).json(await loadProject(id))
  } catch (err) {
    return dbError(res, err)
  }
}

// PATCH/DELETE /api/phases/:id
export async function phase(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const supabase = getSupabase()
    const { data: before } = await supabase.from('project_phases').select('*').eq('id', id).maybeSingle()
    if (!before) return res.status(404).json({ error: 'Fase niet gevonden' })

    if (req.method === 'DELETE') {
      // Tickets in deze fase blijven in het project, zonder fase.
      const { error } = await supabase.from('project_phases').delete().eq('id', id)
      if (error) return dbError(res, error)
      return res.status(200).json(await loadProject(before.project_id))
    }

    const b = readBody(req) || {}
    const out = {}
    const err = text(b, 'name', 'Naam', 80, out, { required: 'name' in b }) || date(b, 'due_date', 'deadline', out)
    if (err) return res.status(400).json({ error: err })
    if ('done' in b) {
      if (typeof b.done !== 'boolean') return res.status(400).json({ error: 'Ongeldige waarde voor afgerond' })
      out.done = b.done
    }
    if ('position' in b) {
      if (!Number.isInteger(b.position) || b.position < 0) return res.status(400).json({ error: 'Ongeldige positie' })
      out.position = b.position
    }
    const { error } = await supabase.from('project_phases').update(out).eq('id', id)
    if (error) return dbError(res, error)
    return res.status(200).json(await loadProject(before.project_id))
  } catch (err) {
    return dbError(res, err)
  }
}

// POST /api/projects/:id/tickets -> nieuw ticket in het project
export async function projectTickets(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const supabase = getSupabase()
    const { data: proj } = await supabase.from('projects').select('*').eq('id', id).maybeSingle()
    if (!proj) return res.status(404).json({ error: 'Project niet gevonden' })
    const body = readBody(req)
    if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })
    const phaseId = await checkPhase(body.phase_id, id)
    if (phaseId === false) return res.status(400).json({ error: 'Fase hoort niet bij dit project' })
    const result = await createTicket({
      req, user,
      body: { ...body, client_id: proj.client_id, contact_id: null },
      extra: { project_id: id, phase_id: phaseId }
    })
    if (result.error) return res.status(400).json({ error: result.error })
    return res.status(201).json(await loadProject(id))
  } catch (err) {
    return dbError(res, err)
  }
}

// null = geen fase, false = ongeldig, anders het nummer.
async function checkPhase(value, projectId) {
  if (value === null || value === undefined || value === '') return null
  const phaseId = parseId(value)
  if (!phaseId) return false
  const { data } = await getSupabase().from('project_phases').select('project_id').eq('id', phaseId).maybeSingle()
  return data?.project_id === projectId ? phaseId : false
}

// PUT /api/tickets/:id/project -> bestaand ticket aan een project (en fase) koppelen of ontkoppelen
export async function ticketProject(req, res) {
  if (req.method !== 'PUT') return methodNotAllowed(res, ['PUT'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const supabase = getSupabase()
    const { data: ticket } = await supabase.from('tickets').select('id, project_id, phase_id').eq('id', id).maybeSingle()
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })
    const b = readBody(req) || {}
    let projectId = null
    let phaseId = null
    if (b.project_id !== null && b.project_id !== undefined && b.project_id !== '') {
      projectId = parseId(b.project_id)
      const { data: proj } = projectId ? await supabase.from('projects').select('id, name').eq('id', projectId).maybeSingle() : { data: null }
      if (!proj) return res.status(400).json({ error: 'Project niet gevonden' })
      phaseId = await checkPhase(b.phase_id, projectId)
      if (phaseId === false) return res.status(400).json({ error: 'Fase hoort niet bij dit project' })
    }
    const { error } = await supabase.from('tickets')
      .update({ project_id: projectId, phase_id: phaseId, updated_by: user.id, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) return dbError(res, error)
    if ((ticket.project_id ?? null) !== projectId) {
      await logEvents(id, user.id, [{ type: 'project', old_value: ticket.project_id ? String(ticket.project_id) : null, new_value: projectId ? String(projectId) : null }])
    }
    return res.status(200).json({ project_id: projectId, phase_id: phaseId })
  } catch (err) {
    return dbError(res, err)
  }
}

// GET/POST /api/project-templates, PATCH/DELETE /api/project-templates/:id
export async function projectTemplates(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('project_templates').select('*').order('name', { ascending: true })
      if (error) return dbError(res, error)
      return res.status(200).json(data)
    }
    const parsed = parseProjectTemplate(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    const { data, error } = await supabase.from('project_templates').insert({ ...parsed.value, created_by: user.id }).select('*').single()
    if (error) return dbError(res, error)
    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}

export async function projectTemplate(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const supabase = getSupabase()
    if (req.method === 'DELETE') {
      const { data, error } = await supabase.from('project_templates').delete().eq('id', id).select('id')
      if (error) return dbError(res, error)
      if (!data.length) return res.status(404).json({ error: 'Sjabloon niet gevonden' })
      return res.status(200).json({ message: 'Sjabloon verwijderd' })
    }
    const parsed = parseProjectTemplate(readBody(req), { partial: true })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    const { data, error } = await supabase.from('project_templates').update({ ...parsed.value, updated_at: new Date().toISOString() }).eq('id', id).select('*')
    if (error) return dbError(res, error)
    if (!data.length) return res.status(404).json({ error: 'Sjabloon niet gevonden' })
    return res.status(200).json(data[0])
  } catch (err) {
    return dbError(res, err)
  }
}
