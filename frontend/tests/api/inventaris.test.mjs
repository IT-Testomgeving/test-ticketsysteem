import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, {
  token, query: { __path: path.split('?')[0], ...Object.fromEntries(new URLSearchParams(path.split('?')[1] || '')) }, body })
const { warrantyBadge, warrantyDays } = await import(process.cwd() + '/src/assets.js')

test('garantie-labels', () => {
  const today = new Date(2026, 11, 21)
  assert.equal(warrantyDays({ warranty_until: '2026-12-21' }, today), 0)
  assert.equal(warrantyBadge({ warranty_until: '2026-12-20' }, today).text, 'Garantie verlopen')
  assert.equal(warrantyBadge({ warranty_until: '2026-12-22' }, today).text, 'Garantie nog 1 dag')
  assert.equal(warrantyBadge({ warranty_until: '2027-02-19' }, today).text, 'Garantie nog 60 dagen')
  assert.equal(warrantyBadge({ warranty_until: '2027-02-20' }, today), null)
  assert.equal(warrantyBadge({ warranty_until: '2020-01-01', status: 'Afgeschreven' }, today), null)
  assert.equal(warrantyBadge({}, today), null)
})

test('inventaris via de API', async () => {
  await api('POST', 'clients', 'tok-ict', { name: 'Bakkerij' })
  await api('POST', 'clients', 'tok-ict', { name: 'Tandarts' })
  await api('POST', 'clients/1/contacts', 'tok-ict', { name: 'Jan' })
  await api('POST', 'clients/2/contacts', 'tok-ict', { name: 'Dr. Smit' })

  assert.equal((await api('POST', 'assets', 'tok-ict', { type: 'Laptop', brand_model: ' ' })).code, 400)
  assert.equal((await api('POST', 'assets', 'tok-ict', { type: 'Broodrooster', brand_model: 'X' })).code, 400)
  assert.equal((await api('POST', 'assets', 'tok-ict', { type: 'Laptop', brand_model: 'X', warranty_until: '31-12-2027' })).code, 400)
  assert.equal((await api('POST', 'assets', 'tok-ict', { type: 'Laptop', brand_model: 'X', client_id: 1, contact_id: 2 })).code, 400, 'gebruiker van andere klant')
  const a1 = await api('POST', 'assets', 'tok-ict', { type: 'Laptop', brand_model: 'Dell Latitude 5440', serial_number: 'SN1', asset_tag: 'BK-001', client_id: 1, contact_id: 1, warranty_until: '2027-03-01' })
  assert.equal(a1.code, 201); assert.equal(a1.body.status, 'In gebruik'); assert.equal(a1.body.warranty_until, '2027-03-01')
  assert.equal((await api('POST', 'assets', 'tok-ict', { type: 'Printer', brand_model: 'HP', asset_tag: 'BK-001' })).code, 400, 'assetnummer uniek')
  const a2 = await api('POST', 'assets', 'tok-ict', { type: 'Printer', brand_model: 'HP LaserJet', client_id: 2 })

  // Koppelen aan ticket van dezelfde klant
  await api('POST', 'tickets', 'tok-ict', { title: 'Laptop start niet', client_id: 1 })
  assert.equal((await api('POST', 'tickets/1/assets', 'tok-ict', { asset_id: a2.body.id })).code, 400, 'apparaat van andere klant')
  assert.equal((await api('POST', 'tickets/1/assets', 'tok-ict', { asset_id: a1.body.id })).code, 201)
  assert.equal((await api('POST', 'tickets/1/assets', 'tok-ict', { asset_id: a1.body.id })).code, 409)
  const d = await api('GET', 'tickets/1')
  assert.deepEqual(d.body.assets.map(a => a.brand_model), ['Dell Latitude 5440'])
  assert.ok(sb.db.ticket_events.some(e => e.type === 'asset_added' && e.new_value === 'Dell Latitude 5440 (BK-001)'))

  // Lijst met tellers en historie per apparaat
  const list = await api('GET', 'assets')
  assert.deepEqual(list.body.map(a => [a.brand_model, a.ticket_count]), [['Dell Latitude 5440', 1], ['HP LaserJet', 0]])
  const detail = await api('GET', `assets/${a1.body.id}`)
  assert.deepEqual(detail.body.tickets.map(t => t.title), ['Laptop start niet'])

  // Wijzigen: andere klant -> gebruiker wordt losgekoppeld
  assert.equal((await api('PATCH', `assets/${a1.body.id}`, 'tok-ict', { client_id: 2 })).code, 200)
  assert.deepEqual([sb.db.assets[0].client_id, sb.db.assets[0].contact_id], [2, null])
  assert.equal((await api('PATCH', `assets/${a1.body.id}`, 'tok-ict', { status: 'Afgeschreven' })).code, 200)

  // Ontkoppelen
  assert.equal((await api('DELETE', `tickets/1/assets?asset_id=${a1.body.id}`)).code, 200)
  assert.equal((await api('DELETE', `tickets/1/assets?asset_id=${a1.body.id}`)).code, 404)

  // Ontbrekende tabellen breken het ticketdetail niet
  sb.missingTables.add('ticket_assets')
  assert.deepEqual((await api('GET', 'tickets/1')).body.assets, [])
  sb.missingTables.delete('ticket_assets')
})
