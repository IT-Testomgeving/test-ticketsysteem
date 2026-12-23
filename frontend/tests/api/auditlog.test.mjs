import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ADMIN, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { diff } = await import(process.cwd() + '/api/_lib/audit.js')
const api = (method, path, token = 'tok-admin', body, query = {}) => call(router, method, { token, query: { __path: path, ...query }, body })

test('verschillen bepalen', () => {
  assert.deepEqual(diff({ id: 1, name: 'A', phone: null, updated_at: 'x' }, { id: 1, name: 'B', phone: null, updated_at: 'y' }), { name: ['A', 'B'] })
  assert.deepEqual(diff(null, { id: 1, name: 'A', phone: null, tags: [] }), { name: [null, 'A'] })
  assert.equal(diff({ notes: 'x'.repeat(400) }, { notes: 'y' }).notes[0].length, 301)
})

test('klant, licentie en documentatie worden vastgelegd', async () => {
  let r = await api('POST', 'clients', 'tok-ict', { name: 'Bakkerij De Korrel', phone: '010 1234567' })
  assert.equal(r.code, 201)
  const clientId = r.body.id
  r = await api('PATCH', `clients/${clientId}`, 'tok-admin', { name: 'Bakkerij De Korrel BV' })
  assert.equal(r.code, 200)
  r = await api('PATCH', `clients/${clientId}`, 'tok-admin', { name: 'Bakkerij De Korrel BV' }) // niets veranderd
  r = await api('POST', `clients/${clientId}/licenses`, 'tok-ict', { product: 'Microsoft 365', quantity: 5 })
  const licId = r.body.id
  r = await api('DELETE', `licenses/${licId}`, 'tok-ict')
  assert.equal(r.code, 200)
  r = await api('PUT', `clients/${clientId}/docs`, 'tok-ict', { isp: 'KPN' })
  r = await api('PUT', `clients/${clientId}/docs`, 'tok-ict', { isp: 'Ziggo' })
  r = await api('POST', `clients/${clientId}/licenses`, 'tok-ict', { product: '' }) // mislukt: niet loggen

  const log = sb.db.audit_log
  assert.deepEqual(log.map(l => [l.action, l.entity]), [
    ['aangemaakt', 'Klant'], ['gewijzigd', 'Klant'], ['aangemaakt', 'Licentie'], ['verwijderd', 'Licentie'],
    ['aangemaakt', 'Documentatie'], ['gewijzigd', 'Documentatie']
  ])
  assert.equal(log[0].actor_id, ICT)
  assert.equal(log[0].client_id, clientId)
  assert.deepEqual(log[1].changes, { name: ['Bakkerij De Korrel', 'Bakkerij De Korrel BV'] })
  assert.equal(log[1].actor_id, ADMIN)
  assert.equal(log[2].label, 'Microsoft 365')
  assert.equal(log[3].client_id, clientId)
  assert.deepEqual(log[5].changes, { isp: ['KPN', 'Ziggo'] })

  // Tickets worden niet in het auditlog gezet (die hebben hun eigen activiteit)
  await api('POST', 'tickets', 'tok-ict', { title: 'Test' })
  assert.equal(sb.db.audit_log.length, 6)
})

test('auditlog lezen met filters en pagina\'s', async () => {
  let r = await api('GET', 'audit', 'tok-ict', null, { limit: 2 })
  assert.equal(r.code, 200)
  assert.equal(r.body.items.length, 2)
  assert.equal(r.body.more, true)
  assert.equal(r.body.items[0].entity, 'Documentatie')
  r = await api('GET', 'audit', 'tok-ict', null, { before: r.body.items[1].id, limit: 50 })
  assert.equal(r.body.items.length, 4)
  assert.equal(r.body.more, false)
  r = await api('GET', 'audit', 'tok-ict', null, { entity: 'Licentie' })
  assert.equal(r.body.items.length, 2)
  r = await api('GET', 'audit', 'tok-ict', null, { actor: ADMIN })
  assert.equal(r.body.items.length, 1)
  r = await api('GET', 'audit', 'tok-ict', null, { actor: 'x' })
  assert.equal(r.code, 400)
  r = await api('GET', 'audit', 'tok-mw')
  assert.equal(r.code, 403)
})
