import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT, MEDEWERKER } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const r = p => import(process.cwd() + p).then(m => m.default)
const tickets = await r('/api/_routes/tickets/index.js')
const one = await r('/api/_routes/tickets/[id]/index.js')
const status = await r('/api/_routes/tickets/[id]/status.js')
const assign = await r('/api/_routes/tickets/[id]/assign.js')
const comments = await r('/api/_routes/tickets/[id]/comments.js')
const attStart = await r('/api/_routes/tickets/[id]/attachments/index.js')
const users = await r('/api/_routes/users/index.js')
const invite = await r('/api/_routes/users/index.js')

test('meldportaal-rechten', async () => {
  // Medewerker maakt melding; Kritiek mag niet
  assert.equal((await call(tickets, 'POST', { token: 'tok-mw', body: { title: 'Brand!', priority: 'Kritiek' } })).code, 400)
  assert.equal((await call(tickets, 'POST', { token: 'tok-mw', body: { title: 'Muis kapot', priority: 'Hoog' } })).code, 201)
  await call(tickets, 'POST', { token: 'tok-ict', body: { title: 'Server traag' } })
  // Lezen mag (alle tickets)
  assert.equal((await call(tickets, 'GET', { token: 'tok-mw' })).body.length, 2)
  // Wijzigen mag niet
  assert.equal((await call(status, 'PATCH', { token: 'tok-mw', query: { id: '1' }, body: { status: 'Gesloten' } })).code, 403)
  assert.equal((await call(assign, 'PATCH', { token: 'tok-mw', query: { id: '1' }, body: { assigned_to: ICT } })).code, 403)
  assert.equal((await call(one, 'PATCH', { token: 'tok-mw', query: { id: '1' }, body: { title: 'x', description: '', priority: 'Laag' } })).code, 403)
  assert.equal((await call(one, 'DELETE', { token: 'tok-mw', query: { id: '2' } })).code, 403)
  // Niet toewijzen aan een medewerker
  assert.equal((await call(assign, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { assigned_to: MEDEWERKER } })).code, 400)
  // Interne notities: medewerker kan ze niet maken en niet zien
  await call(comments, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { body: 'Garantie checken', internal: true } })
  await call(comments, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { body: 'We komen eraan' } })
  const c = await call(comments, 'POST', { token: 'tok-mw', query: { id: '1' }, body: { body: 'Dank!', internal: true } })
  assert.equal(c.body.internal, false)
  const dMw = await call(one, 'GET', { token: 'tok-mw', query: { id: '1' } })
  assert.deepEqual(dMw.body.comments.map(x => x.body), ['We komen eraan', 'Dank!'])
  const dIct = await call(one, 'GET', { token: 'tok-ict', query: { id: '1' } })
  assert.equal(dIct.body.comments.length, 3)
  // Bijlagen: alleen bij eigen melding
  assert.equal((await call(attStart, 'POST', { token: 'tok-mw', query: { id: '1' }, body: { file_name: 'foto.jpg', size: 100 } })).code, 200)
  assert.equal((await call(attStart, 'POST', { token: 'tok-mw', query: { id: '2' }, body: { file_name: 'foto.jpg', size: 100 } })).code, 403)
  // Gebruikerslijst zonder e-mail
  const u = await call(users, 'GET', { token: 'tok-mw' })
  assert.ok(u.body.every(x => !('email' in x)))
  // Beheerder kan medewerker uitnodigen
  assert.equal((await call(invite, 'POST', { token: 'tok-admin', body: { email: 'jan@ictmyday.nl', full_name: 'Jan', role: 'medewerker' } })).code, 201)
  assert.equal(sb.db.profiles.at(-1).role, 'medewerker')
  assert.equal((await call(invite, 'POST', { token: 'tok-mw', body: { email: 'x@ictmyday.nl', full_name: 'X', role: 'medewerker' } })).code, 403)
})
