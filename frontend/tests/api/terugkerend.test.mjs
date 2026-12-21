import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body, headers) => call(router, method, { token, query: { __path: path }, body, headers })
const { nextRun, firstRun, describe, runDueTasks } = await import(process.cwd() + '/api/_lib/recurring.js')
const { makeIsOffDay } = await import(process.cwd() + '/api/_lib/sla.js')

test('volgende uitvoerdatum', () => {
  const off = makeIsOffDay()
  // Werkdag: vrijdag 18 dec -> maandag 21; donderdag 24 dec -> maandag 28 (Kerst + weekend)
  assert.equal(nextRun({ frequency: 'werkdag' }, '2026-12-18', off), '2026-12-21')
  assert.equal(nextRun({ frequency: 'werkdag' }, '2026-12-24', off), '2026-12-28')
  assert.equal(nextRun({ frequency: 'werkdag' }, '2026-12-24', makeIsOffDay(['2026-12-28'])), '2026-12-29')
  // Wekelijks op maandag (1) en zondag (7)
  assert.equal(nextRun({ frequency: 'wekelijks', weekday: 1 }, '2026-12-21', off), '2026-12-28')
  assert.equal(nextRun({ frequency: 'wekelijks', weekday: 7 }, '2026-12-21', off), '2026-12-27')
  // Maandelijks op de 31e -> laatste dag in kortere maanden, schrikkeljaar 2028
  assert.equal(nextRun({ frequency: 'maandelijks', day_of_month: 31 }, '2027-01-31', off), '2027-02-28')
  assert.equal(nextRun({ frequency: 'maandelijks', day_of_month: 31 }, '2028-01-31', off), '2028-02-29')
  assert.equal(nextRun({ frequency: 'maandelijks', day_of_month: 15 }, '2026-12-14', off), '2026-12-15')
  assert.equal(nextRun({ frequency: 'maandelijks', day_of_month: 15 }, '2026-12-15', off), '2027-01-15')
  assert.equal(nextRun({ frequency: 'maandelijks', day_of_month: 5 }, '2026-12-20', off), '2027-01-05')
  // Jaarlijks
  assert.equal(nextRun({ frequency: 'jaarlijks', day_of_month: 1, month: 3 }, '2026-12-21', off), '2027-03-01')
  assert.equal(nextRun({ frequency: 'jaarlijks', day_of_month: 29, month: 2 }, '2026-12-21', off), '2027-02-28')
  // Eerste keer is inclusief vandaag
  assert.equal(firstRun({ frequency: 'wekelijks', weekday: 1 }, '2026-12-21', off), '2026-12-21')
  assert.equal(describe({ frequency: 'maandelijks', day_of_month: 31 }), 'Elke maand op de 31e')
})

test('taken beheren en de dagelijkse run', async () => {
  assert.equal((await api('POST', 'recurring', 'tok-ict', { title: 'X', frequency: 'elke-dag' })).code, 400)
  assert.equal((await api('POST', 'recurring', 'tok-ict', { title: 'X', frequency: 'wekelijks', weekday: 9 })).code, 400)
  const t = await api('POST', 'recurring', 'tok-ict', { title: 'Back-up controleren', frequency: 'werkdag', priority: 'Hoog', category: 'Software', assigned_to: ICT })
  assert.equal(t.code, 201); assert.equal(t.body.schedule, 'Elke werkdag')

  // Dagelijkse run op een vaste datum: taak is aan de beurt
  const task = sb.db.recurring_tasks[0]
  task.next_run = '2026-12-21'
  const created = await runDueTasks({ today: '2026-12-21' })
  assert.equal(created.length, 1)
  const ticket = sb.db.tickets.at(-1)
  assert.deepEqual([ticket.title, ticket.priority, ticket.assigned_to, ticket.recurring_task_id], ['Back-up controleren', 'Hoog', ICT, task.id])
  assert.ok(ticket.due_at)
  assert.deepEqual([task.last_run, task.next_run], ['2026-12-21', '2026-12-22'])
  // Nog een keer op dezelfde dag: niets
  assert.equal((await runDueTasks({ today: '2026-12-21' })).length, 0)
  // Gemiste dagen: één ticket en daarna vanaf vandaag verder
  task.next_run = '2026-12-14'
  assert.equal((await runDueTasks({ today: '2026-12-22' })).length, 1)
  assert.equal(task.next_run, '2026-12-23')
  // Uitgeschakeld: niets
  assert.equal((await api('PATCH', `recurring/${task.id}`, 'tok-ict', { active: false })).code, 200)
  task.next_run = '2026-12-20'
  assert.equal((await runDueTasks({ today: '2026-12-23' })).length, 0)

  // Handmatig uitvoeren
  const n = sb.db.tickets.length
  const run = await api('POST', 'recurring/run', 'tok-ict', { id: task.id })
  assert.equal(run.code, 201); assert.equal(sb.db.tickets.length, n + 1)

  // Cron-route: zonder sleutel niet, met sleutel wel; beheerder mag handmatig (POST)
  assert.equal((await api('GET', 'cron/daily', null)).code, 401)
  process.env.CRON_SECRET = 'geheim-123'
  assert.equal((await api('GET', 'cron/daily', null, undefined, { authorization: 'Bearer fout' })).code, 401)
  const ok = await api('GET', 'cron/daily', null, undefined, { authorization: 'Bearer geheim-123' })
  assert.equal(ok.code, 200); assert.equal(ok.body.recurring.ok, true)
  assert.equal((await api('POST', 'cron/daily', 'tok-ict')).code, 403)
  assert.equal((await api('POST', 'cron/daily', 'tok-admin')).code, 200)
  const log = await api('GET', 'cron/log', 'tok-admin')
  assert.equal(log.body.cron_secret_set, true)
  assert.ok(log.body.items.filter(i => i.job === 'terugkerend').length >= 2)
  assert.ok(log.body.items.some(i => i.job === 'backup' && i.status === 'overgeslagen'))
  assert.equal((await api('DELETE', `recurring/${task.id}`)).code, 200)
})
