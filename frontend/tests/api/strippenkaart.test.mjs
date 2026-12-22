import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('strippenkaart: bijkopen, verbruik en saldo', async () => {
  const klant = (await api('POST', 'clients', 'tok-ict', { name: 'Huisarts' })).body
  const andere = (await api('POST', 'clients', 'tok-ict', { name: 'Notaris' })).body
  const t1 = (await api('POST', 'tickets', 'tok-ict', { title: 'A', client_id: klant.id })).body.id
  const t2 = (await api('POST', 'tickets', 'tok-ict', { title: 'B', client_id: andere.id })).body.id

  // Uren vóór de eerste bundel tellen niet mee
  await api('POST', `tickets/${t1}/time`, 'tok-ict', { work_date: '2026-11-30', minutes: 300 })

  assert.equal((await api('POST', `clients/${klant.id}/bundles`, 'tok-ict', { hours: 10, purchase_date: '2026-12-01' })).code, 403)
  const bad = async (body, msg) => {
    const r = await api('POST', `clients/${klant.id}/bundles`, 'tok-admin', body)
    assert.equal(r.code, 400); assert.match(r.body.error, msg)
  }
  await bad({ hours: 0, purchase_date: '2026-12-01' }, /uren/)
  await bad({ hours: 'tien', purchase_date: '2026-12-01' }, /uren/)
  await bad({ hours: 10, purchase_date: '1-12-2026' }, /aankoopdatum/)
  await bad({ hours: 10, purchase_date: '2026-12-01', price: '-5' }, /prijs/)
  assert.equal((await api('POST', 'clients/999/bundles', 'tok-admin', { hours: 1, purchase_date: '2026-12-01' })).code, 404)

  const b1 = await api('POST', `clients/${klant.id}/bundles`, 'tok-admin', { hours: '10', purchase_date: '2026-12-01', price: '850,00', notes: 'Factuur 2026-118' })
  assert.equal(b1.code, 201); assert.equal(b1.body.minutes, 600); assert.equal(b1.body.price, 850)
  await api('POST', `clients/${klant.id}/bundles`, 'tok-admin', { hours: '2,5', purchase_date: '2026-12-15' })

  // Factureerbaar telt, niet-factureerbaar niet, andere klant niet
  await api('POST', `tickets/${t1}/time`, 'tok-ict', { work_date: '2026-12-02', minutes: 90 })
  await api('POST', `tickets/${t1}/time`, 'tok-ict', { work_date: '2026-12-03', minutes: 60, billable: false })
  await api('POST', `tickets/${t2}/time`, 'tok-ict', { work_date: '2026-12-03', minutes: 120 })

  let s = (await api('GET', `clients/${klant.id}/bundles`, 'tok-ict')).body
  assert.equal(s.purchased, 750); assert.equal(s.used, 90); assert.equal(s.balance, 660)
  assert.equal(s.since, '2026-12-01')
  assert.equal(s.bundles[0].purchase_date, '2026-12-15') // nieuwste eerst

  // Negatief mag
  await api('POST', `tickets/${t1}/time`, 'tok-ict', { work_date: '2026-12-20', minutes: 720 })
  s = (await api('GET', `clients/${klant.id}/bundles`, 'tok-ict')).body
  assert.equal(s.balance, -60)

  // Klantenlijst bevat het saldo; klant zonder bundel = null
  const list = (await api('GET', 'clients', 'tok-ict')).body
  assert.equal(list.find(c => c.id === klant.id).bundle.balance, -60)
  assert.equal(list.find(c => c.id === andere.id).bundle, null)
  assert.deepEqual((await api('GET', `clients/${andere.id}/bundles`, 'tok-ict')).body.bundles, [])

  // Verwijderen
  assert.equal((await api('DELETE', `bundles/${b1.body.id}`, 'tok-ict')).code, 403)
  assert.equal((await api('DELETE', `bundles/${b1.body.id}`, 'tok-admin')).code, 200)
  assert.equal((await api('DELETE', `bundles/${b1.body.id}`, 'tok-admin')).code, 404)
  s = (await api('GET', `clients/${klant.id}/bundles`, 'tok-ict')).body
  assert.equal(s.since, '2026-12-15'); assert.equal(s.purchased, 150); assert.equal(s.used, 720); assert.equal(s.balance, -570)

  // Zonder tabel: klantenlijst werkt gewoon
  sb.missingTables.add('hour_bundles')
  const r = await api('GET', 'clients', 'tok-ict')
  assert.equal(r.code, 200); assert.equal(r.body[0].bundle, null)
  sb.missingTables.delete('hour_bundles')
})
