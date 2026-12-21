import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'
const r = p => import(process.cwd() + p).then(m => m.default)
const tickets = await r('/api/_routes/tickets/index.js')
const one = await r('/api/_routes/tickets/[id]/index.js')
const status = await r('/api/_routes/tickets/[id]/status.js')
const cats = await r('/api/_routes/categories/index.js')
const cat = await r('/api/_routes/categories/[id].js')

test('categorieën en deadlines', async () => {
  // Categorieën lezen
  assert.equal((await call(cats, 'GET', { token: 'tok-ict' })).body.length, 6)
  // Alleen beheerder beheert
  assert.equal((await call(cats, 'POST', { token: 'tok-ict', body: { name: 'Telefonie' } })).code, 403)
  const add = await call(cats, 'POST', { token: 'tok-admin', body: { name: ' Telefonie ' } })
  assert.equal(add.code, 201); assert.equal(add.body.name, 'Telefonie'); assert.equal(add.body.sort_order, 70)
  assert.equal((await call(cats, 'POST', { token: 'tok-admin', body: { name: 'Telefonie' } })).code, 409)
  assert.equal((await call(cats, 'POST', { token: 'tok-admin', body: { name: '' } })).code, 400)
  assert.equal((await call(cat, 'PATCH', { token: 'tok-admin', query: { id: '7' }, body: { name: 'Hardware' } })).code, 409)
  assert.equal((await call(cat, 'PATCH', { token: 'tok-admin', query: { id: '7' }, body: { active: false } })).code, 200)
  assert.equal((await call(cats, 'GET', { token: 'tok-ict' })).body.length, 6)
  assert.equal((await call(cats, 'GET', { token: 'tok-admin' })).body.length, 7)

  // Ticket met categorie + deadline
  assert.equal((await call(tickets, 'POST', { token: 'tok-ict', body: { title: 'x', category: 'Telefonie' } })).code, 400) // uitgeschakeld
  assert.equal((await call(tickets, 'POST', { token: 'tok-ict', body: { title: 'x', category: 'Bestaat niet' } })).code, 400)
  const c = await call(tickets, 'POST', { token: 'tok-ict', body: { title: 'Printer vast', priority: 'Kritiek', category: 'Printer' } })
  assert.equal(c.code, 201)
  const t = sb.db.tickets[0]
  assert.equal(t.category, 'Printer')
  assert.ok(t.due_at > t.created_at, 'deadline na aanmaken')
  const due1 = t.due_at

  // Prioriteit omlaag -> deadline later; categorie wijzigen wordt gelogd
  assert.equal((await call(one, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { title: 'Printer vast', description: '', priority: 'Laag', category: 'Hardware' } })).code, 200)
  assert.ok(sb.db.tickets[0].due_at > due1)
  assert.ok(sb.db.ticket_events.some(e => e.type === 'category' && e.old_value === 'Printer' && e.new_value === 'Hardware'))
  // Zonder category-veld blijft categorie staan
  await call(one, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { title: 'Printer vast', description: '', priority: 'Laag' } })
  assert.equal(sb.db.tickets[0].category, 'Hardware')
  // Categorie leegmaken
  await call(one, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { title: 'Printer vast', description: '', priority: 'Laag', category: null } })
  assert.equal(sb.db.tickets[0].category, null)

  // Opgelost -> resolved_at; heropenen -> leeg
  await call(status, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { status: 'Opgelost' } })
  assert.ok(sb.db.tickets[0].resolved_at)
  const res1 = sb.db.tickets[0].resolved_at
  await call(status, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { status: 'Gesloten' } })
  assert.equal(sb.db.tickets[0].resolved_at, res1, 'Opgelost -> Gesloten houdt oplosmoment')
  await call(status, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { status: 'Open' } })
  assert.equal(sb.db.tickets[0].resolved_at, null)
})
