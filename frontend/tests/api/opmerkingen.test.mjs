import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ADMIN, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'

const r = p => import(process.cwd() + p).then(m => m.default)
const tickets = await r('/api/_routes/tickets/index.js')
const one = await r('/api/_routes/tickets/[id]/index.js')
const status = await r('/api/_routes/tickets/[id]/status.js')
const assign = await r('/api/_routes/tickets/[id]/assign.js')
const comments = await r('/api/_routes/tickets/[id]/comments.js')

test('opmerkingen en activiteitenlog', async () => {
  assert.equal((await call(tickets, 'POST', { token: 'tok-ict', body: { title: 'Laptop start niet', priority: 'Hoog' } })).code, 201)
  assert.deepEqual(sb.db.ticket_events.map(e => e.type), ['created'])

  await call(status, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { status: 'In behandeling' } })
  await call(status, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { status: 'In behandeling' } }) // geen wijziging
  await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: ICT } })
  await call(one, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { title: 'Laptop start niet op', description: 'Zwart scherm', priority: 'Kritiek' } })
  await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: null } })

  const ev = sb.db.ticket_events.map(e => [e.type, e.old_value, e.new_value, e.actor_id])
  assert.deepEqual(ev, [
    ['created', null, null, ICT],
    ['status', 'Open', 'In behandeling', ADMIN],
    ['assigned_to', null, ICT, ADMIN],
    ['title', 'Laptop start niet', 'Laptop start niet op', ICT],
    ['description', null, null, ICT],
    ['priority', 'Hoog', 'Kritiek', ICT],
    ['assigned_to', ICT, null, ADMIN]
  ])

  assert.equal((await call(comments, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { body: '   ' } })).code, 400)
  assert.equal((await call(comments, 'POST', { token: 'tok-ict', query: { id: '99' }, body: { body: 'x' } })).code, 404)
  assert.equal((await call(comments, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { body: 'Heb je hem al herstart?' } })).code, 201)
  const c2 = await call(comments, 'POST', { token: 'tok-admin', query: { id: '1' }, body: { body: 'Garantie loopt nog', internal: true } })
  assert.equal(c2.body.internal, true)
  assert.equal(sb.db.tickets[0].updated_by, ADMIN)

  const d = await call(one, 'GET', { token: 'tok-ict', query: { id: '1' } })
  assert.equal(d.code, 200)
  assert.equal(d.body.ticket.title, 'Laptop start niet op')
  assert.deepEqual(d.body.comments.map(c => [c.body, c.internal, c.author_id]), [
    ['Heb je hem al herstart?', false, ICT], ['Garantie loopt nog', true, ADMIN]])
  assert.equal(d.body.events.length, 7)
  assert.equal((await call(one, 'GET', { token: 'tok-ict', query: { id: '42' } })).code, 404)
  assert.equal((await call(one, 'GET', { query: { id: '1' } })).code, 401)
  assert.equal((await call(status, 'PATCH', { token: 'tok-admin', query: { id: '42' }, body: { status: 'Open' } })).code, 404)
})
