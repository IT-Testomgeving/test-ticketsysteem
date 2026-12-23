import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { budgetState, parseProject, parseTemplatePhases } = await import(process.cwd() + '/api/_lib/projects.js')
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

sb.db.clients = [{ id: 1, name: 'Bakkerij De Korrel', active: true }]

test('budget en invoer controleren', () => {
  assert.equal(budgetState(null, 600), null)
  assert.equal(budgetState(10, 300), 'ok')
  assert.equal(budgetState(10, 480), 'bijna')
  assert.equal(budgetState(10, 601), 'over')
  assert.match(parseProject({ name: 'X', start_date: '2027-02-01', due_date: '2027-01-01' }).error, /vóór/)
  assert.match(parseProject({ name: 'X', status: 'Klaar' }).error, /status/)
  assert.match(parseProject({ name: 'X', budget_hours: -2 }).error, /Budget/)
  assert.equal(parseProject({ name: 'X', budget_hours: '7,5' }).value.budget_hours, 7.5)
  assert.match(parseTemplatePhases([{ name: '' }]).error, /naam/)
  assert.deepEqual(parseTemplatePhases([{ name: 'A', tasks: ['Een', { title: 'Twee', priority: 'Hoog' }, ''] }]).value,
    [{ name: 'A', tasks: [{ title: 'Een', priority: 'Normaal' }, { title: 'Twee', priority: 'Hoog' }] }])
})

test('project uit sjabloon met fasen, tickets en uren', async () => {
  let r = await api('POST', 'project-templates', 'tok-admin', {
    name: 'Nieuwe werkplek', budget_hours: 2,
    phases: [{ name: 'Voorbereiden', tasks: ['Hardware bestellen'] }, { name: 'Inrichten', tasks: ['Pc installeren', { title: 'Printer', priority: 'Laag' }] }]
  })
  assert.equal(r.code, 201)
  const templateId = r.body.id

  r = await api('POST', 'projects', 'tok-ict', { name: 'Werkplek Jan', client_id: 1, owner_id: ICT, template_id: templateId, due_date: '2027-01-15' })
  assert.equal(r.code, 201, JSON.stringify(r.body))
  const id = r.body.id
  assert.equal(r.body.status, 'Gepland')
  assert.equal(Number(r.body.budget_hours), 2)

  r = await api('GET', `projects/${id}`)
  assert.equal(r.code, 200)
  assert.deepEqual(r.body.phases.map(p => [p.name, p.ticket_count]), [['Voorbereiden', 1], ['Inrichten', 2]])
  assert.equal(r.body.tickets.length, 3)
  assert.ok(r.body.tickets.every(t => t.client_id === 1))
  assert.equal(r.body.tickets.find(t => t.title === 'Printer').priority, 'Laag')
  assert.equal(r.body.progress, 0)

  // Uren boeken en tickets sluiten
  const [t1, t2] = r.body.tickets
  sb.db.time_entries = [{ id: 1, ticket_id: t1.id, minutes: 90, billable: true }, { id: 2, ticket_id: t2.id, minutes: 15, billable: true }]
  sb.db.tickets.find(t => t.id === t1.id).status = 'Opgelost'
  r = await api('GET', 'projects')
  const p = r.body.find(x => x.id === id)
  assert.equal(p.minutes, 105)
  assert.equal(p.open_count, 2)
  assert.equal(p.progress, 33)
  assert.equal(p.budget_state, 'bijna')
  r = await api('GET', `projects/${id}`)
  assert.equal(r.body.phases[0].complete, true)
  assert.equal(r.body.phases[1].complete, false)

  // Ticket toevoegen in een fase
  r = await api('POST', `projects/${id}/tickets`, 'tok-ict', { title: 'Mailbox instellen', phase_id: r.body.phases[1].id })
  assert.equal(r.code, 201)
  assert.equal(r.body.phases[1].ticket_count, 3)
  r = await api('POST', `projects/${id}/tickets`, 'tok-ict', { title: 'X', phase_id: 999 })
  assert.equal(r.code, 400)

  // Fase toevoegen, afvinken, verwijderen
  r = await api('POST', `projects/${id}/phases`, 'tok-ict', { name: 'Nazorg' })
  assert.equal(r.code, 201)
  const nazorg = r.body.phases.at(-1)
  assert.equal(nazorg.position, 2)
  r = await api('PATCH', `phases/${nazorg.id}`, 'tok-ict', { done: true })
  assert.equal(r.body.phases.at(-1).complete, true)
  r = await api('DELETE', `phases/${nazorg.id}`)
  assert.equal(r.body.phases.length, 2)

  // Status en budget bijwerken
  r = await api('PATCH', `projects/${id}`, 'tok-ict', { status: 'Actief', budget_hours: 1 })
  assert.equal(r.code, 200)
  assert.equal(r.body.budget_state, 'over')
  r = await api('PATCH', `projects/${id}`, 'tok-ict', { start_date: '2027-02-01' })
  assert.equal(r.code, 400)
})

test('bestaand ticket koppelen en project verwijderen', async () => {
  let r = await api('POST', 'tickets', 'tok-ict', { title: 'Losse vraag' })
  const ticketId = r.body.id
  r = await api('POST', 'projects', 'tok-ict', { name: 'Klein project' })
  const id = r.body.id
  r = await api('PUT', `tickets/${ticketId}/project`, 'tok-ict', { project_id: id })
  assert.equal(r.code, 200)
  assert.equal(sb.db.tickets.find(t => t.id === ticketId).project_id, id)
  assert.ok(sb.db.ticket_events.some(e => e.ticket_id === ticketId && e.type === 'project'))
  r = await api('PUT', `tickets/${ticketId}/project`, 'tok-ict', { project_id: 9999 })
  assert.equal(r.code, 400)
  r = await api('PUT', `tickets/${ticketId}/project`, 'tok-ict', { project_id: null })
  assert.equal(sb.db.tickets.find(t => t.id === ticketId).project_id, null)
  r = await api('POST', 'projects', 'tok-ict', { name: 'Y', owner_id: 'geen-uuid' })
  assert.equal(r.code, 400)
  r = await api('DELETE', `projects/${id}`)
  assert.equal(r.code, 200)
  r = await api('GET', `projects/${id}`)
  assert.equal(r.code, 404)
})
