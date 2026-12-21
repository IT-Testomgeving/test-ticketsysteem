import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT, ADMIN } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, {
  token, query: { __path: path.split('?')[0], ...Object.fromEntries(new URLSearchParams(path.split('?')[1] || '')) }, body })
const { parseDuration, formatMinutes, decimalHours, monthRange, sumBy, timeToCsv } = await import(process.cwd() + '/src/time.js')

test('duur invoeren en tonen', () => {
  const cases = { '90': 90, '1:30': 90, '0:45': 45, '1,5': 90, '1.25': 75, '1u30': 90, '2u': 120, '45m': 45, '2 uur': 120, '1,5u': 90, '': null, 'abc': null, '1:75': null, '0': null, '0:00': null }
  for (const [input, expected] of Object.entries(cases)) assert.equal(parseDuration(input), expected, input)
  assert.equal(formatMinutes(45), '45m'); assert.equal(formatMinutes(120), '2u'); assert.equal(formatMinutes(95), '1u 35m')
  assert.equal(decimalHours(90), '1,50')
  assert.deepEqual(monthRange(0, new Date(2026, 11, 21)), { from: '2026-12-01', to: '2026-12-31' })
  assert.deepEqual(monthRange(-1, new Date(2026, 2, 31)), { from: '2026-02-01', to: '2026-02-28' })
  const g = sumBy([{ minutes: 30, billable: true, k: 'a' }, { minutes: 60, billable: false, k: 'a' }, { minutes: 15, billable: true, k: 'b' }], e => e.k)
  assert.deepEqual(g, [{ label: 'a', minutes: 90, billable: 30 }, { label: 'b', minutes: 15, billable: 15 }])
  const csv = timeToCsv([{ work_date: '2026-12-21', client_id: 1, ticket_id: 7, ticket_title: '=Kassa', user_id: 'u', minutes: 90, billable: true, description: 'Herstart; getest' }],
    { clientName: () => 'Bakkerij', nameOf: () => 'Piet' })
  assert.ok(csv.startsWith('\uFEFFDatum;Klant;Ticket;Titel;Medewerker;Minuten;Uren;Factureerbaar;Omschrijving'))
  assert.ok(csv.includes("2026-12-21;Bakkerij;7;'=Kassa;Piet;90;1,50;ja;\"Herstart; getest\""))
})

test('urenregels via de API', async () => {
  await api('POST', 'clients', 'tok-ict', { name: 'Bakkerij' })
  await api('POST', 'tickets', 'tok-ict', { title: 'Kassa', client_id: 1, category: 'Hardware' })
  assert.equal((await api('POST', 'tickets/1/time', 'tok-ict', { work_date: '2026-12-21', minutes: 0 })).code, 400)
  assert.equal((await api('POST', 'tickets/1/time', 'tok-ict', { work_date: '2026-02-30', minutes: 10 })).code, 400)
  assert.equal((await api('POST', 'tickets/9/time', 'tok-ict', { work_date: '2026-12-21', minutes: 10 })).code, 404)
  const e1 = await api('POST', 'tickets/1/time', 'tok-ict', { work_date: '2026-12-21', minutes: 90, description: 'Kassa herstart' })
  assert.equal(e1.code, 201); assert.equal(e1.body.user_id, ICT); assert.equal(e1.body.billable, true)
  await api('POST', 'tickets/1/time', 'tok-admin', { work_date: '2026-11-30', minutes: 30, billable: false })

  // Rechten: ICT mag andermans regel niet wijzigen, beheerder wel
  assert.equal((await api('PATCH', 'time/2', 'tok-ict', { minutes: 10 })).code, 403)
  assert.equal((await api('PATCH', 'time/1', 'tok-admin', { billable: false })).code, 200)
  assert.equal((await api('PATCH', 'time/1', 'tok-ict', { billable: true, minutes: 75 })).code, 200)
  assert.equal(sb.db.time_entries[0].minutes, 75)

  // Ticketlijst en detail
  const list = await api('GET', 'tickets')
  assert.equal(list.body[0].time_minutes, 105)
  const d = await api('GET', 'tickets/1')
  assert.equal(d.body.time_entries.length, 2)

  // Overzicht per periode
  assert.equal((await api('GET', 'time?from=2026-12-31&to=2026-12-01')).code, 400)
  const dec = await api('GET', 'time?from=2026-12-01&to=2026-12-31')
  assert.deepEqual(dec.body.map(e => [e.minutes, e.client_id, e.ticket_title, e.category]), [[75, 1, 'Kassa', 'Hardware']])
  assert.equal((await api('GET', 'time?from=2026-11-01&to=2026-12-31')).body.length, 2)

  assert.equal((await api('DELETE', 'time/2', 'tok-ict')).code, 403)
  assert.equal((await api('DELETE', 'time/1', 'tok-ict')).code, 200)
  assert.equal(sb.db.time_entries.length, 1)
  void ADMIN
})

test('ticketlijst werkt ook als de urentabel (nog) ontbreekt', async () => {
  sb.missingTables.add('time_entries')
  const list = await api('GET', 'tickets')
  assert.equal(list.code, 200); assert.equal(list.body[0].time_minutes, 0)
  const d = await api('GET', 'tickets/1')
  assert.equal(d.code, 200); assert.deepEqual(d.body.time_entries, [])
  sb.missingTables.delete('time_entries')
})
