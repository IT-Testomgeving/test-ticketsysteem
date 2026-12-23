import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { monthRange, billingMethod } = await import(process.cwd() + '/api/_lib/billing.js')
const api = (method, path, token = 'tok-admin', body, query = {}) => call(router, method, { token, query: { __path: path, ...query }, body })

sb.db.clients = [{ id: 1, name: 'Bakkerij De Korrel', client_number: 'K001', active: true }, { id: 2, name: 'Apotheek Zon', active: true }]
sb.db.client_contracts = [
  { id: 1, client_id: 1, name: 'Nacalculatie', type: 'Nacalculatie', hourly_rate: 80, start_date: '2026-01-01', end_date: null },
  { id: 2, client_id: 2, name: 'Strippen', type: 'Strippenkaart', hourly_rate: null, start_date: '2026-01-01', end_date: null }
]
sb.db.tickets = [
  { id: 10, title: 'Printer', client_id: 1, status: 'Open' },
  { id: 11, title: 'Mail', client_id: 2, status: 'Open' },
  { id: 12, title: 'Intern', client_id: null, status: 'Open' }
]
sb.db.time_entries = [
  { id: 1, ticket_id: 10, user_id: ICT, work_date: '2026-12-03', minutes: 90, billable: true, description: 'Driver' },
  { id: 2, ticket_id: 10, user_id: ICT, work_date: '2026-12-10', minutes: 30, billable: false },
  { id: 3, ticket_id: 11, user_id: ICT, work_date: '2026-12-11', minutes: 60, billable: true },
  { id: 4, ticket_id: 10, user_id: ICT, work_date: '2026-11-30', minutes: 45, billable: true },
  { id: 5, ticket_id: 12, user_id: ICT, work_date: '2026-12-12', minutes: 20, billable: true }
]

test('maanden en afrekenwijze', () => {
  assert.deepEqual(monthRange('2026-02'), { from: '2026-02-01', to: '2026-02-28' })
  assert.equal(monthRange('2026-13'), null)
  assert.equal(billingMethod(null), 'Geen contract')
  assert.equal(billingMethod({ type: 'Strippenkaart', hourly_rate: 70 }), 'Strippenkaart')
  assert.equal(billingMethod({ type: 'Beheercontract', hourly_rate: 95 }), 'Uurtarief')
  assert.equal(billingMethod({ type: 'Beheercontract', hourly_rate: null }), 'Beheercontract')
})

test('overzicht per maand', async () => {
  const r = await api('GET', 'billing', 'tok-ict', null, { month: '2026-12' })
  assert.equal(r.code, 200)
  assert.deepEqual(r.body.lines.map(l => l.id), [3, 1, 5])
  const korrel = r.body.clients.find(c => c.client_id === 1)
  assert.equal(korrel.minutes, 90)
  assert.equal(korrel.amount, 120)
  assert.equal(korrel.open_amount, 120)
  assert.deepEqual(r.body.clients.find(c => c.client_id === 2).methods, ['Strippenkaart'])
  assert.equal(r.body.clients.find(c => c.client_id === null).client_name, 'Geen klant')
  assert.equal((await api('GET', 'billing', 'tok-ict', null, { month: 'dec' })).code, 400)
})

test('markeren als gefactureerd, slot op uren en terugzetten', async () => {
  let r = await api('POST', 'billing/invoice', 'tok-ict', { month: '2026-12', client_id: 1 })
  assert.equal(r.code, 403)
  r = await api('POST', 'billing/invoice', 'tok-admin', { month: '2026-12', client_id: 1, invoice_ref: 'F2026-001' })
  assert.equal(r.code, 200)
  assert.equal(r.body.count, 1)
  const e1 = sb.db.time_entries.find(e => e.id === 1)
  assert.ok(e1.invoiced_at)
  assert.equal(e1.invoice_ref, 'F2026-001')
  assert.equal(sb.db.time_entries.find(e => e.id === 4).invoiced_at, undefined)

  r = await api('POST', 'billing/invoice', 'tok-admin', { month: '2026-12', client_id: 1 })
  assert.equal(r.code, 400)
  r = await api('POST', 'billing/invoice', 'tok-admin', { entry_ids: [1] })
  assert.equal(r.code, 409)
  r = await api('POST', 'billing/invoice', 'tok-admin', { entry_ids: [2] })
  assert.equal(r.code, 400)

  r = await api('PATCH', 'time/1', 'tok-ict', { minutes: 60 })
  assert.equal(r.code, 409)
  r = await api('DELETE', 'time/1', 'tok-admin')
  assert.equal(r.code, 409)

  r = await api('GET', 'billing', 'tok-ict', null, { month: '2026-12' })
  const korrel = r.body.clients.find(c => c.client_id === 1)
  assert.equal(korrel.open_amount, 0)
  assert.equal(r.body.lines.find(l => l.id === 1).invoice_ref, 'F2026-001')

  r = await api('POST', 'billing/invoice', 'tok-admin', { entry_ids: [1], undo: true })
  assert.equal(r.code, 200)
  assert.equal(sb.db.time_entries.find(e => e.id === 1).invoiced_at, null)
  r = await api('POST', 'billing/invoice', 'tok-admin', { entry_ids: [3, 5], invoice_ref: 'x'.repeat(61) })
  assert.equal(r.code, 400)
  r = await api('POST', 'billing/invoice', 'tok-admin', { month: '2026-12', client_id: null })
  assert.equal(r.code, 200)
  assert.ok(sb.db.time_entries.find(e => e.id === 5).invoiced_at)
})
