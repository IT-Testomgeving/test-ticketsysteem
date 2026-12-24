import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { computeHealth } = await import(process.cwd() + '/api/_lib/health.js')

const NOW = Date.parse('2026-12-24T10:00:00Z')
const ago = d => new Date(NOW - d * 86400000).toISOString()
const base = { contracts: [{ id: 1, client_id: 1, name: 'Beheer', start_date: '2026-01-01', end_date: null }], expiring: [], bundles: new Map(), today: '2026-12-24', now: NOW }

test('gezonde klant', () => {
  const [h] = computeHealth({ ...base, clientIds: [1], tickets: [{ client_id: 1, status: 'Open', priority: 'Normaal', created_at: ago(3) }] })
  assert.equal(h.status, 'goed')
  assert.deepEqual(h.reasons, [])
})

test('signalen', () => {
  const tickets = [
    ...Array.from({ length: 6 }, (_, i) => ({ client_id: 1, status: 'Gesloten', priority: 'Normaal', created_at: ago(i + 1) })),
    { client_id: 1, status: 'Open', priority: 'Kritiek', created_at: ago(40), due_at: ago(1) },
    { client_id: 1, status: 'Gesloten', priority: 'Normaal', created_at: ago(50), satisfaction: 'negatief', satisfaction_at: ago(20) },
    { client_id: 1, status: 'Gesloten', priority: 'Normaal', created_at: ago(55), satisfaction: 'negatief', satisfaction_at: ago(25) },
    { client_id: 1, status: 'Gesloten', priority: 'Normaal', created_at: ago(60), satisfaction: 'positief', satisfaction_at: ago(30) }
  ]
  const [h] = computeHealth({
    ...base,
    clientIds: [1],
    tickets,
    contracts: [{ id: 1, client_id: 1, name: 'Beheer', start_date: '2026-01-01', end_date: '2027-01-10' }],
    expiring: [{ client_id: 1, days_left: -2, auto_renew: false }, { client_id: 1, days_left: 12 }],
    bundles: new Map([[1, { purchased: 600, balance: -30 }]])
  })
  assert.equal(h.status, 'risico')
  const kinds = h.reasons.map(r => r.kind)
  for (const k of ['tickets', 'kritiek', 'sla', 'tevredenheid', 'contract', 'strippen', 'verloopt']) assert.ok(kinds.includes(k), k)
  assert.equal(h.reasons[0].level, 'risico')
  assert.match(h.reasons.find(r => r.kind === 'tickets').text, /6 tickets in 30 dagen/)
  assert.match(h.reasons.find(r => r.kind === 'contract').text, /10-01-2027/)
})

test('geen contract en strippen bijna op = aandacht', () => {
  const [h] = computeHealth({
    ...base, clientIds: [2], contracts: [],
    tickets: [{ client_id: 2, status: 'Gesloten', priority: 'Normaal', created_at: ago(10), satisfaction: 'negatief', satisfaction_at: ago(5) }],
    bundles: new Map([[2, { purchased: 600, balance: 60 }]])
  })
  assert.equal(h.status, 'aandacht')
  assert.deepEqual(h.reasons.map(r => r.kind).sort(), ['contract', 'strippen', 'tevredenheid'])
})

test('route', async () => {
  sb.db.clients = [{ id: 1, name: 'A', active: true }, { id: 2, name: 'B', active: false }]
  sb.db.tickets = [{ id: 1, client_id: 1, status: 'Open', priority: 'Kritiek', created_at: new Date().toISOString() }]
  const r = await call(router, 'GET', { token: 'tok-ict', query: { __path: 'clients/health' } })
  assert.equal(r.code, 200, JSON.stringify(r.body))
  assert.deepEqual(r.body.map(h => [h.client_id, h.status]), [[1, 'risico']])
  const r2 = await call(router, 'GET', { token: 'tok-mw', query: { __path: 'clients/health' } })
  assert.equal(r2.code, 403)
})
