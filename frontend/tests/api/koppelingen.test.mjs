import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('tickets koppelen', async () => {
  for (const title of ['Origineel: mail', 'Ook mail kapot', 'Server traag']) await api('POST', 'tickets', 'tok-ict', { title })
  assert.equal((await api('POST', 'tickets/1/links', 'tok-ict', { linked_ticket_id: 1, kind: 'gerelateerd' })).code, 400)
  assert.equal((await api('POST', 'tickets/1/links', 'tok-ict', { linked_ticket_id: 99, kind: 'gerelateerd' })).code, 404)
  assert.equal((await api('POST', 'tickets/1/links', 'tok-ict', { linked_ticket_id: 3, kind: 'raar' })).code, 400)

  assert.equal((await api('POST', 'tickets/1/links', 'tok-ict', { linked_ticket_id: 3, kind: 'gerelateerd' })).code, 201)
  assert.equal((await api('POST', 'tickets/3/links', 'tok-ict', { linked_ticket_id: 1, kind: 'gerelateerd' })).code, 409, 'al gekoppeld (andere richting)')

  // #2 is dubbel van #1, meteen sluiten
  assert.equal((await api('POST', 'tickets/2/links', 'tok-ict', { linked_ticket_id: 1, kind: 'dubbel', close: true })).code, 201)
  const t2 = sb.db.tickets.find(t => t.id === 2)
  assert.equal(t2.status, 'Gesloten'); assert.ok(t2.resolved_at)
  assert.equal((await api('POST', 'tickets/2/links', 'tok-ict', { linked_ticket_id: 3, kind: 'dubbel' })).code, 409, 'maar één origineel')

  const d1 = await api('GET', 'tickets/1')
  assert.deepEqual(d1.body.links.map(l => [l.relation, l.other.id]).sort(), [['gerelateerd', 3], ['heeft_dubbel', 2]])
  const d2 = await api('GET', 'tickets/2')
  assert.deepEqual(d2.body.links.map(l => [l.relation, l.other.id, l.other.title]), [['dubbel_van', 1, 'Origineel: mail']])
  const list = await api('GET', 'tickets')
  assert.equal(list.body.find(t => t.id === 2).duplicate_of, 1)
  assert.equal(list.body.find(t => t.id === 1).duplicate_of, null)
  assert.ok(sb.db.ticket_events.some(e => e.ticket_id === 1 && e.type === 'has_duplicate' && e.new_value === '2'))

  // Verwijderen
  const linkId = d2.body.links[0].id
  assert.equal((await api('DELETE', `links/${linkId}`)).code, 200)
  assert.equal((await api('DELETE', `links/${linkId}`)).code, 404)
  assert.equal((await api('GET', 'tickets')).body.find(t => t.id === 2).duplicate_of, null)

  // Ontbrekende tabel breekt de lijst niet
  sb.missingTables.add('ticket_links')
  assert.equal((await api('GET', 'tickets')).code, 200)
  assert.deepEqual((await api('GET', 'tickets/1')).body.links, [])
  sb.missingTables.delete('ticket_links')
})
