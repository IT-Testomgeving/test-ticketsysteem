import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('klanten, contactpersonen en tickets over klanten', async () => {
  assert.equal((await api('POST', 'clients', 'tok-ict', { name: '  ' })).code, 400)
  assert.equal((await api('POST', 'clients', 'tok-ict', { name: 'Bakkerij De Korrel', email: 'geen-mail' })).code, 400)
  const k1 = await api('POST', 'clients', 'tok-ict', { name: ' Bakkerij De Korrel ', client_number: 'K-001', phone: '010 123 4567' })
  assert.equal(k1.code, 201); assert.equal(k1.body.name, 'Bakkerij De Korrel'); assert.deepEqual(k1.body.contacts, [])
  assert.equal((await api('POST', 'clients', 'tok-ict', { name: 'bakkerij de korrel' })).code, 409, 'naam uniek, hoofdletterongevoelig')
  assert.equal((await api('POST', 'clients', 'tok-ict', { name: 'Ander', client_number: 'K-001' })).code, 409, 'klantnummer uniek')
  const k2 = await api('POST', 'clients', 'tok-admin', { name: 'Tandarts Smit' })
  assert.equal((await api('POST', 'clients', null, { name: 'X' })).code, 401)

  // Contactpersonen
  const c1 = await api('POST', `clients/${k1.body.id}/contacts`, 'tok-ict', { name: 'Jan de Bakker', role: 'Eigenaar', email: 'jan@korrel.nl' })
  assert.equal(c1.code, 201)
  const c2 = await api('POST', `clients/${k2.body.id}/contacts`, 'tok-ict', { name: 'Dr. Smit' })
  assert.equal((await api('POST', 'clients/999/contacts', 'tok-ict', { name: 'X' })).code, 404)
  assert.equal((await api('PATCH', `contacts/${c1.body.id}`, 'tok-ict', { phone: '06 1234 5678' })).code, 200)
  const list = await api('GET', 'clients')
  assert.deepEqual(list.body.map(c => [c.name, c.contacts.length]), [['Bakkerij De Korrel', 1], ['Tandarts Smit', 1]])
  assert.equal(list.body[0].contacts[0].phone, '06 1234 5678')

  // Ticket over klant
  assert.equal((await api('POST', 'tickets', 'tok-ict', { title: 'Kassa', client_id: 999 })).code, 400)
  assert.equal((await api('POST', 'tickets', 'tok-ict', { title: 'Kassa', client_id: k1.body.id, contact_id: c2.body.id })).code, 400, 'contact van andere klant')
  const t = await api('POST', 'tickets', 'tok-ict', { title: 'Kassa start niet', client_id: k1.body.id, contact_id: c1.body.id })
  assert.equal(t.code, 201)
  assert.deepEqual([sb.db.tickets[0].client_id, sb.db.tickets[0].contact_id], [k1.body.id, c1.body.id])

  // Andere klant zonder contact -> contact wordt losgekoppeld, gelogd
  const base = { title: 'Kassa start niet', description: '', priority: 'Normaal' }
  assert.equal((await api('PATCH', 'tickets/1', 'tok-ict', { ...base, client_id: k2.body.id })).code, 200)
  assert.deepEqual([sb.db.tickets[0].client_id, sb.db.tickets[0].contact_id], [k2.body.id, null])
  assert.ok(sb.db.ticket_events.some(e => e.type === 'client_id' && e.new_value === String(k2.body.id)))
  assert.ok(sb.db.ticket_events.some(e => e.type === 'contact_id' && e.new_value === null))
  // Zonder client_id-veld blijft klant staan
  await api('PATCH', 'tickets/1', 'tok-ict', base)
  assert.equal(sb.db.tickets[0].client_id, k2.body.id)

  // Archiveren: bestaande koppeling mag blijven, nieuw ticket niet
  assert.equal((await api('PATCH', `clients/${k2.body.id}`, 'tok-ict', { active: false })).code, 200)
  assert.equal((await api('PATCH', 'tickets/1', 'tok-ict', { ...base, client_id: k2.body.id })).code, 200)
  assert.equal((await api('POST', 'tickets', 'tok-ict', { title: 'x', client_id: k2.body.id })).code, 400)
  assert.equal((await api('PATCH', `clients/${k1.body.id}`, 'tok-ict', { name: 'Tandarts Smit' })).code, 409)

  // Contactpersoon verwijderen -> ticketverwijzing leeg
  await api('PATCH', 'tickets/1', 'tok-ict', { ...base, client_id: k1.body.id, contact_id: c1.body.id })
  assert.equal((await api('DELETE', `contacts/${c1.body.id}`)).code, 200)
  assert.equal(sb.db.tickets[0].contact_id, null)

  // Soort opmerking
  assert.equal((await api('POST', 'tickets/1/comments', 'tok-ict', { body: 'Klant gebeld', kind: 'gebeld' })).body.kind, 'gebeld')
  assert.equal((await api('POST', 'tickets/1/comments', 'tok-ict', { body: 'x', kind: 'fax' })).code, 400)
  assert.equal((await api('POST', 'tickets/1/comments', 'tok-ict', { body: 'Gewone notitie' })).body.kind, 'notitie')

  // Rol medewerker bestaat niet meer
  assert.equal((await api('POST', 'users', 'tok-admin', { email: 'x@y.nl', full_name: 'X', role: 'medewerker' })).code, 400)
})
