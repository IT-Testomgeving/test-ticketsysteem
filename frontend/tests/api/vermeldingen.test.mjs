import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT, ADMIN } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { findMentions } = await import(process.cwd() + '/api/_lib/inbox.js')
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('@vermeldingen herkennen', () => {
  const people = [
    { id: 'a', full_name: 'Thijn Vennink', email: 'thijn@ictmyday.nl', role: 'beheerder', active: true },
    { id: 'b', full_name: 'Piet', email: 'piet.jansen@ictmyday.nl', role: 'ict', active: true },
    { id: 'c', full_name: 'Oud', email: 'oud@x.nl', role: 'ict', active: false }
  ]
  assert.deepEqual(findMentions('@thijn vennink kun je kijken?', people), ['a'])
  assert.deepEqual(findMentions('Overleg met @Piet en @thijn.', people), ['a', 'b'])
  assert.deepEqual(findMentions('cc @piet.jansen', people), ['b'])
  assert.deepEqual(findMentions('mail naar piet@ictmyday.nl', people), [])
  assert.deepEqual(findMentions('@Pieter is iemand anders', people), [])
  assert.deepEqual(findMentions('@Oud', people), [])
})

test('meldingen in het systeem', async () => {
  const t = (await api('POST', 'tickets', 'tok-ict', { title: 'Server plat' })).body.id
  await api('POST', `tickets/${t}/comments`, 'tok-ict', { body: 'Kan @Thijn hiernaar kijken? cc @Piet' })
  let inbox = (await api('GET', 'inbox', 'tok-admin')).body
  assert.equal(inbox.unread, 1)
  assert.equal(inbox.items[0].kind, 'vermelding'); assert.equal(inbox.items[0].ticket_id, t)
  assert.match(inbox.items[0].text, /^Piet noemde je in #\d+ Server plat: Kan @Thijn/)
  assert.equal((await api('GET', 'inbox', 'tok-ict')).body.unread, 0) // zichzelf noemen telt niet

  // Toewijzen aan een ander = melding; aan jezelf niet
  await api('PATCH', `tickets/${t}/assign`, 'tok-admin', { assigned_to: ICT })
  inbox = (await api('GET', 'inbox', 'tok-ict')).body
  assert.equal(inbox.unread, 1); assert.match(inbox.items[0].text, /^Thijn wees #\d+ Server plat aan je toe$/)
  await api('PATCH', `tickets/${t}/assign`, 'tok-admin', { assigned_to: ADMIN })
  assert.equal((await api('GET', 'inbox', 'tok-admin')).body.unread, 1)

  // Gelezen markeren
  assert.equal((await api('POST', 'inbox', 'tok-ict', {})).code, 400)
  await api('POST', 'inbox', 'tok-ict', { ids: [inbox.items[0].id] })
  assert.equal((await api('GET', 'inbox', 'tok-ict')).body.unread, 0)
  await api('POST', 'inbox', 'tok-admin', { all: true })
  assert.equal((await api('GET', 'inbox', 'tok-admin')).body.unread, 0)
  // Je kunt meldingen van een ander niet lezen of markeren
  assert.ok(sb.db.user_notifications.filter(n => n.user_id === ADMIN).every(n => n.read_at))

  // Zonder tabel: opmerking plaatsen lukt gewoon
  sb.missingTables.add('user_notifications')
  assert.equal((await api('POST', `tickets/${t}/comments`, 'tok-ict', { body: 'Hoi @Thijn' })).code, 201)
  assert.deepEqual((await api('GET', 'inbox', 'tok-ict')).body, { items: [], unread: 0, available: false })
  sb.missingTables.delete('user_notifications')
})
