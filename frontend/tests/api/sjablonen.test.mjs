import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('sjablonen', async () => {
  const bad = async (body, msg, code = 400) => {
    const r = await api('POST', 'templates', 'tok-ict', body)
    assert.equal(r.code, code, JSON.stringify(body)); assert.match(r.body.error, msg)
  }
  await bad({ type: 'mail', name: 'x' }, /soort/)
  await bad({ type: 'ticket', name: '', title: 'x' }, /Naam/)
  await bad({ type: 'ticket', name: 'Onboarding' }, /Titel/)
  await bad({ type: 'notitie', name: 'Leeg' }, /Tekst/)
  await bad({ type: 'ticket', name: 'X', title: 'x', priority: 'Spoed' }, /prioriteit/)
  await bad({ type: 'ticket', name: 'X', title: 'x', category: 'Bestaat niet' }, /categorie/)
  await bad({ type: 'ticket', name: 'X', title: 'x', checklist: 'stap 1' }, /lijst/)
  await bad({ type: 'ticket', name: 'X', title: 'x', checklist: Array.from({ length: 51 }, (_, i) => `stap ${i}`) }, /Maximaal 50/)

  const t = await api('POST', 'templates', 'tok-ict', {
    type: 'ticket', name: 'Nieuwe medewerker', title: 'Onboarding nieuwe medewerker', body: 'Naam:\nStartdatum:',
    priority: 'Hoog', category: 'Account & toegang', checklist: ['Account aanmaken', '  ', 'Licentie toewijzen', 'Laptop klaarzetten']
  })
  assert.equal(t.code, 201, JSON.stringify(t.body))
  assert.deepEqual(t.body.checklist, ['Account aanmaken', 'Licentie toewijzen', 'Laptop klaarzetten'])
  await bad({ type: 'ticket', name: 'nieuwe MEDEWERKER', title: 'x' }, /al een sjabloon/, 409)
  // Zelfde naam mag wel als vaste tekst
  const n = await api('POST', 'templates', 'tok-ict', { type: 'notitie', name: 'Nieuwe medewerker', body: 'Account is aangemaakt, wachtwoord volgt per sms.' })
  assert.equal(n.code, 201)

  const p = await api('PATCH', `templates/${t.body.id}`, 'tok-ict', { checklist: ['Account aanmaken'], priority: null })
  assert.equal(p.code, 200); assert.deepEqual(p.body.checklist, ['Account aanmaken']); assert.equal(p.body.priority, null)
  assert.equal(p.body.title, 'Onboarding nieuwe medewerker')
  assert.equal((await api('PATCH', `templates/${t.body.id}`, 'tok-ict', { type: 'notitie' })).code, 400)
  assert.equal((await api('PATCH', `templates/${t.body.id}`, 'tok-ict', { title: '' })).code, 400)
  assert.equal((await api('PATCH', `templates/${n.body.id}`, 'tok-ict', { body: '' })).code, 400)
  assert.equal((await api('PATCH', 'templates/999', 'tok-ict', { name: 'x' })).code, 404)

  const list = (await api('GET', 'templates', 'tok-ict')).body
  assert.equal(list.length, 2)
  assert.equal((await api('DELETE', `templates/${n.body.id}`, 'tok-ict')).code, 200)
  assert.equal((await api('DELETE', `templates/${n.body.id}`, 'tok-ict')).code, 404)

  sb.missingTables.add('templates')
  assert.deepEqual((await api('GET', 'templates', 'tok-ict')).body, [])
  sb.missingTables.delete('templates')
})

test('checklist in tickets', async () => {
  assert.equal((await api('POST', 'tickets', 'tok-ict', { title: 'x', checklist: [42] })).code, 400)
  const id = (await api('POST', 'tickets', 'tok-ict', { title: 'Onboarding Jan', checklist: ['Account aanmaken', 'Laptop klaarzetten'] })).body.id
  let d = (await api('GET', `tickets/${id}`, 'tok-ict')).body
  assert.deepEqual(d.checklist.map(i => [i.text, i.done, i.position]), [['Account aanmaken', false, 0], ['Laptop klaarzetten', false, 1]])

  assert.equal((await api('POST', `tickets/${id}/checklist`, 'tok-ict', { text: '  ' })).code, 400)
  assert.equal((await api('POST', `tickets/999/checklist`, 'tok-ict', { text: 'x' })).code, 404)
  const added = await api('POST', `tickets/${id}/checklist`, 'tok-ict', { text: 'Uitleg geven' })
  assert.equal(added.code, 201); assert.equal(added.body[0].position, 2)
  assert.equal((await api('POST', `tickets/${id}/checklist`, 'tok-ict', { items: Array.from({ length: 48 }, (_, i) => `r${i}`) })).code, 400)

  const first = d.checklist[0]
  const done = await api('PATCH', `checklist/${first.id}`, 'tok-admin', { done: true })
  assert.equal(done.body.done, true); assert.ok(done.body.done_at); assert.equal(done.body.done_by, '11111111-1111-1111-1111-111111111111')
  assert.equal((await api('PATCH', `checklist/${first.id}`, 'tok-admin', { done: 'ja' })).code, 400)
  assert.equal((await api('PATCH', `checklist/${first.id}`, 'tok-admin', { text: '' })).code, 400)
  assert.equal((await api('PATCH', `checklist/${first.id}`, 'tok-admin', {})).code, 400)
  assert.equal((await api('PATCH', `checklist/${first.id}`, 'tok-admin', { text: 'Account + mailbox aanmaken' })).body.text, 'Account + mailbox aanmaken')

  // Tijdlijn en voortgang in de lijst
  d = (await api('GET', `tickets/${id}`, 'tok-ict')).body
  assert.ok(d.events.some(e => e.type === 'checklist_done' && e.new_value === 'Account aanmaken'))
  let t = (await api('GET', 'tickets', 'tok-ict')).body.find(x => x.id === id)
  assert.deepEqual(t.checklist, { done: 1, total: 3 })
  await api('PATCH', `checklist/${first.id}`, 'tok-ict', { done: false })
  d = (await api('GET', `tickets/${id}`, 'tok-ict')).body
  assert.ok(d.events.some(e => e.type === 'checklist_undone'))
  assert.equal(d.checklist[0].done_by, null)

  assert.equal((await api('DELETE', `checklist/${first.id}`, 'tok-ict')).code, 200)
  assert.equal((await api('DELETE', `checklist/${first.id}`, 'tok-ict')).code, 404)
  t = (await api('GET', 'tickets', 'tok-ict')).body.find(x => x.id === id)
  assert.deepEqual(t.checklist, { done: 0, total: 2 })
  assert.equal((await api('GET', 'tickets', 'tok-ict')).body.find(x => x.id !== id)?.checklist ?? null, null)

  // Zonder tabel: ticket aanmaken lukt, lijst en detail werken
  sb.missingTables.add('ticket_checklist_items')
  const r = await api('POST', 'tickets', 'tok-ict', { title: 'Zonder tabel', checklist: ['a'] })
  assert.equal(r.code, 201)
  assert.equal((await api('GET', 'tickets', 'tok-ict')).code, 200)
  assert.deepEqual((await api('GET', `tickets/${r.body.id}`, 'tok-ict')).body.checklist, [])
  sb.missingTables.delete('ticket_checklist_items')
})
