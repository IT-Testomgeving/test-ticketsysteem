import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { dueDateFor, responseDueFor, scheduleOf, businessMinutesBetween } = await import(process.cwd() + '/api/_lib/sla.js')
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

// Voert fn uit alsof het nu `iso` is.
async function at(iso, fn) {
  const RealDate = Date
  const fixed = RealDate.parse(iso)
  globalThis.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [fixed])) }
    static now() { return fixed }
  }
  try { return await fn() } finally { globalThis.Date = RealDate }
}

test('werktijden en tijden uit een contract', () => {
  const always = { hours: '24/7', resolve_minutes: { Kritiek: 120 }, response_minutes: { Kritiek: 30 } }
  // Zaterdag 26 dec 2026 (Tweede Kerstdag) 10:00 NL: 24/7 telt gewoon door
  assert.equal(dueDateFor('Kritiek', '2026-12-26T09:00:00Z', { contract: always }), '2026-12-26T11:00:00.000Z')
  assert.equal(responseDueFor('Kritiek', '2026-12-26T09:00:00Z', { contract: always }), '2026-12-26T09:30:00.000Z')
  // Over middernacht heen
  assert.equal(dueDateFor('Kritiek', '2026-12-26T22:30:00Z', { contract: always }), '2026-12-27T00:30:00.000Z')
  // Prioriteit zonder eigen tijd: standaardtijd, maar wel in de werktijden van het contract
  assert.equal(dueDateFor('Hoog', '2026-12-26T09:00:00Z', { contract: always }), '2026-12-26T17:30:00.000Z')
  // Zonder contract: geen reactietijd, standaard deadline
  assert.equal(responseDueFor('Kritiek', '2026-12-26T09:00:00Z'), null)
  assert.equal(dueDateFor('Kritiek', '2026-12-26T09:00:00Z'), '2026-12-28T11:30:00.000Z')

  // Aangepast: ma-za 7:00-19:00, feestdagen vrij
  const custom = { hours: 'aangepast', work_start: 420, work_end: 1140, work_days: [1, 2, 3, 4, 5, 6], holidays_off: true, resolve_minutes: { Hoog: 240 } }
  assert.deepEqual(scheduleOf(custom), { start: 420, end: 1140, days: [1, 2, 3, 4, 5, 6], holidays: true })
  // Vr 8 jan 2027 18:00 NL: 1 uur vrijdag, 3 uur zaterdag -> za 10:00 NL
  assert.equal(dueDateFor('Hoog', '2027-01-08T17:00:00Z', { contract: custom }), '2027-01-09T09:00:00.000Z')
  // Za 26 dec is Tweede Kerstdag (vrij), zo 27 geen werkdag -> ma 28 7:00 + 4 uur
  assert.equal(dueDateFor('Hoog', '2026-12-26T09:00:00Z', { contract: custom }), '2026-12-28T10:00:00.000Z')
  // Pauze meten in de werktijden van het contract
  assert.equal(businessMinutesBetween('2026-12-26T09:00:00Z', '2026-12-26T10:00:00Z', undefined, scheduleOf(always)), 60)
  assert.equal(businessMinutesBetween('2026-12-26T09:00:00Z', '2026-12-26T10:00:00Z'), 0)
  // Ongeldige werktijden vallen terug op de standaard
  assert.deepEqual(scheduleOf({ hours: 'aangepast', work_start: 600, work_end: 500, work_days: [1] }).days, [1, 2, 3, 4, 5])
})

test('contracten beheren en deadlines van tickets', async () => {
  const klant = (await api('POST', 'clients', 'tok-ict', { name: 'Tandarts Zuid' })).body
  const andere = (await api('POST', 'clients', 'tok-ict', { name: 'Bakkerij' })).body

  // Ticket op za 26 dec 10:00 NL, nog zonder contract: standaard deadline (ma 12:30 NL)
  const created = await at('2026-12-26T09:00:00Z', () =>
    api('POST', 'tickets', 'tok-ict', { title: 'Server plat', priority: 'Kritiek', client_id: klant.id }))
  const t = sb.db.tickets.find(x => x.id === created.body.id)
  assert.equal(t.due_at, '2026-12-28T11:30:00.000Z')
  assert.equal(t.contract_id, null); assert.equal(t.response_due_at, null)

  const contract = {
    name: 'Beheer 24/7', type: 'Beheercontract', start_date: '2026-12-01', hourly_rate: '85.5',
    hours: '24/7', response_minutes: { Kritiek: 30, Hoog: null }, resolve_minutes: { Kritiek: 120 }
  }
  // Alleen beheerders
  assert.equal((await api('POST', `clients/${klant.id}/contracts`, 'tok-ict', contract)).code, 403)
  // Controles
  const bad = async (patch, msg) => {
    const r = await api('POST', `clients/${klant.id}/contracts`, 'tok-admin', { ...contract, ...patch })
    assert.equal(r.code, 400, JSON.stringify(patch)); assert.match(r.body.error, msg)
  }
  await bad({ name: ' ' }, /Naam/)
  await bad({ type: 'Gratis' }, /type/)
  await bad({ start_date: '2026-13-01' }, /startdatum/)
  await bad({ end_date: '2026-11-01' }, /vóór de startdatum/)
  await bad({ hourly_rate: -1 }, /uurtarief/)
  await bad({ resolve_minutes: { Spoed: 10 } }, /prioriteit/)
  await bad({ response_minutes: { Kritiek: 0 } }, /reactietijd/)
  await bad({ hours: 'aangepast', work_start: 420, work_end: 1140, work_days: [] }, /werkdag/)
  await bad({ hours: 'aangepast', work_start: 600, work_end: 500, work_days: [1] }, /na het begin/)
  assert.equal((await api('POST', 'clients/999/contracts', 'tok-admin', contract)).code, 404)

  // Contract toevoegen: open ticket van deze klant krijgt nieuwe deadlines
  const add = await api('POST', `clients/${klant.id}/contracts`, 'tok-admin', contract)
  assert.equal(add.code, 201, JSON.stringify(add.body))
  assert.equal(add.body.recalculated, 1)
  assert.equal(add.body.hourly_rate, 85.5)
  assert.deepEqual(add.body.response_minutes, { Kritiek: 30 })
  assert.equal(t.contract_id, add.body.id)
  assert.equal(t.due_at, '2026-12-26T11:00:00.000Z')
  assert.equal(t.response_due_at, '2026-12-26T09:30:00.000Z')

  // Klantenlijst toont contracten
  const list = (await api('GET', 'clients', 'tok-ict')).body
  assert.equal(list.find(c => c.id === klant.id).contracts[0].name, 'Beheer 24/7')
  assert.deepEqual(list.find(c => c.id === andere.id).contracts, [])
  assert.equal((await api('GET', `clients/${klant.id}/contracts`, 'tok-ict')).body.length, 1)

  // Eerste opmerking = eerste reactie; een tweede verandert dat niet
  await at('2026-12-26T09:10:00Z', () => api('POST', `tickets/${t.id}/comments`, 'tok-ict', { body: 'Klant gebeld', kind: 'gebeld' }))
  assert.equal(t.first_response_at, '2026-12-26T09:10:00.000Z')
  await at('2026-12-26T09:50:00Z', () => api('POST', `tickets/${t.id}/comments`, 'tok-ict', { body: 'Nog een' }))
  assert.equal(t.first_response_at, '2026-12-26T09:10:00.000Z')

  // Ander ticket: statuswijziging vanaf Open telt ook als eerste reactie
  const created2 = await at('2026-12-26T09:00:00Z', () =>
    api('POST', 'tickets', 'tok-ict', { title: 'Mail', priority: 'Kritiek', client_id: klant.id }))
  const t2 = sb.db.tickets.find(x => x.id === created2.body.id)
  assert.equal(t2.contract_id, add.body.id)
  await at('2026-12-26T09:20:00Z', () => api('PATCH', `tickets/${t2.id}/status`, 'tok-ict', { status: 'In behandeling' }))
  assert.equal(t2.first_response_at, '2026-12-26T09:20:00.000Z')

  // Pauze in 24/7: een uur op zaterdag telt mee
  await at('2026-12-26T09:30:00Z', () => api('PATCH', `tickets/${t2.id}/status`, 'tok-ict', { status: 'Wacht op klant' }))
  await at('2026-12-26T10:30:00Z', () => api('PATCH', `tickets/${t2.id}/status`, 'tok-ict', { status: 'In behandeling' }))
  assert.equal(t2.sla_paused_minutes, 60)
  assert.equal(t2.due_at, '2026-12-26T12:00:00.000Z')

  // Ticket naar een andere klant: standaard SLA, geen contract meer
  await api('PATCH', `tickets/${t2.id}`, 'tok-ict', { title: 'Mail', description: '', priority: 'Kritiek', client_id: andere.id })
  assert.equal(t2.contract_id, null); assert.equal(t2.response_due_at, null)
  assert.equal(t2.due_at, '2026-12-28T12:30:00.000Z') // 240 + 60 pauze-minuten vanaf ma 8:30

  // Contract laten eindigen vóór de aanmaakdatum: ticket valt terug op de standaard
  assert.equal((await api('PATCH', `contracts/${add.body.id}`, 'tok-ict', { end_date: '2026-12-20' })).code, 403)
  assert.equal((await api('PATCH', `contracts/${add.body.id}`, 'tok-admin', { end_date: '2026-11-20' })).code, 400)
  const end = await api('PATCH', `contracts/${add.body.id}`, 'tok-admin', { end_date: '2026-12-20' })
  assert.equal(end.code, 200); assert.equal(end.body.end_date, '2026-12-20'); assert.equal(end.body.name, 'Beheer 24/7')
  assert.equal(t.contract_id, null)
  assert.equal(t.due_at, '2026-12-28T11:30:00.000Z')

  // Verwijderen
  assert.equal((await api('DELETE', `contracts/${add.body.id}`, 'tok-admin')).code, 200)
  assert.equal((await api('DELETE', `contracts/${add.body.id}`, 'tok-admin')).code, 404)
})

test('zonder contracttabel (SQL 16 nog niet uitgevoerd) werkt alles zoals eerst', async () => {
  sb.missingTables.add('client_contracts')
  const klant = (await api('POST', 'clients', 'tok-ict', { name: 'Zonder tabel' })).body
  assert.deepEqual(klant.contracts, [])
  const r = await at('2026-12-26T09:00:00Z', () => api('POST', 'tickets', 'tok-ict', { title: 'x', priority: 'Kritiek', client_id: klant.id }))
  assert.equal(r.code, 201)
  assert.equal(sb.db.tickets.find(x => x.id === r.body.id).due_at, '2026-12-28T11:30:00.000Z')
  const list = await api('GET', 'clients', 'tok-ict')
  assert.equal(list.code, 200)
  sb.missingTables.delete('client_contracts')
})
