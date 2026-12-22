import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT, ADMIN } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body, query = {}) => call(router, method, { token, query: { __path: path, ...query }, body })

test('maandoverzicht per klant', async () => {
  const klant = (await api('POST', 'clients', 'tok-ict', { name: 'Apotheek', client_number: 'K-7' })).body
  const andere = (await api('POST', 'clients', 'tok-ict', { name: 'Anders' })).body
  const t1 = (await api('POST', 'tickets', 'tok-ict', { title: 'Printer', client_id: klant.id })).body.id
  const t2 = (await api('POST', 'tickets', 'tok-ict', { title: 'Wifi', client_id: klant.id })).body.id
  const t3 = (await api('POST', 'tickets', 'tok-ict', { title: 'Elders', client_id: andere.id })).body.id

  // Contract met tarief tot half december, daarna een duurder contract
  await api('POST', `clients/${klant.id}/contracts`, 'tok-admin', { name: 'Oud', type: 'Nacalculatie', start_date: '2026-01-01', end_date: '2026-12-15', hourly_rate: 80 })
  await api('POST', `clients/${klant.id}/contracts`, 'tok-admin', { name: 'Nieuw', type: 'Strippenkaart', start_date: '2026-12-16', hourly_rate: 90 })
  await api('POST', `clients/${klant.id}/bundles`, 'tok-admin', { hours: 5, purchase_date: '2026-11-01' })
  await api('POST', `clients/${klant.id}/bundles`, 'tok-admin', { hours: 2, purchase_date: '2026-12-10' })

  await api('POST', `tickets/${t1}/time`, 'tok-ict', { work_date: '2026-11-20', minutes: 60 }) // vorige maand
  await api('POST', `tickets/${t1}/time`, 'tok-ict', { work_date: '2026-12-02', minutes: 90, description: 'Toner vervangen' })
  await api('POST', `tickets/${t2}/time`, 'tok-admin', { work_date: '2026-12-20', minutes: 30 })
  await api('POST', `tickets/${t2}/time`, 'tok-ict', { work_date: '2026-12-21', minutes: 45, billable: false })
  await api('POST', `tickets/${t3}/time`, 'tok-ict', { work_date: '2026-12-05', minutes: 600 }) // andere klant
  await api('POST', `tickets/${t1}/time`, 'tok-ict', { work_date: '2027-01-02', minutes: 15 }) // volgende maand

  assert.equal((await api('GET', `clients/${klant.id}/report`, 'tok-ict', null, { month: '2026-13' })).code, 400)
  assert.equal((await api('GET', `clients/999/report`, 'tok-ict', null, { month: '2026-12' })).code, 404)
  assert.equal((await api('GET', `clients/${klant.id}/report`, null, null, { month: '2026-12' })).code, 401)

  const r = await api('GET', `clients/${klant.id}/report`, 'tok-ict', null, { month: '2026-12' })
  assert.equal(r.code, 200, JSON.stringify(r.body))
  const rep = r.body
  assert.equal(rep.from, '2026-12-01'); assert.equal(rep.to, '2026-12-31')
  assert.equal(rep.client.client_number, 'K-7')
  assert.deepEqual(rep.contracts.map(c => c.name), ['Nieuw', 'Oud'])
  assert.deepEqual(rep.lines.map(l => [l.work_date, l.ticket_title, l.minutes, l.rate, l.amount]), [
    ['2026-12-02', 'Printer', 90, 80, 120],
    ['2026-12-20', 'Wifi', 30, 90, 45],
    ['2026-12-21', 'Wifi', 45, null, null]
  ])
  assert.equal(rep.lines[0].user_name, 'Piet'); assert.equal(rep.lines[1].user_name, 'Thijn')
  assert.equal(rep.lines[0].description, 'Toner vervangen')
  assert.deepEqual(rep.totals, { minutes: 165, billable_minutes: 120, non_billable_minutes: 45, amount: 165, unpriced_billable_minutes: 0 })
  // Strippenkaart: begin 300 - 60 = 240, +120 gekocht, -120 verbruikt = 240
  assert.deepEqual(rep.bundle, { since: '2026-11-01', opening: 240, bought: 120, used: 120, closing: 240 })

  // Maand zonder uren en zonder tarief
  const jan = (await api('GET', `clients/${andere.id}/report`, 'tok-ict', null, { month: '2026-11' })).body
  assert.deepEqual(jan.lines, []); assert.equal(jan.totals.amount, null); assert.equal(jan.bundle, null)
  const dec = (await api('GET', `clients/${andere.id}/report`, 'tok-ict', null, { month: '2026-12' })).body
  assert.equal(dec.totals.unpriced_billable_minutes, 600); assert.equal(dec.totals.amount, null)
  void ICT; void ADMIN
})
