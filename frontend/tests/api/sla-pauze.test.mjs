import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path.split('?')[0], ...Object.fromEntries(new URLSearchParams(path.split('?')[1] || '')) }, body })

test('pauze tijdens Wacht op klant en extra vrije dagen', async () => {
  // Ticket aanmaken op een vast moment (ma 21 dec 2026 10:00 NL)
  await api('POST', 'tickets', 'tok-ict', { title: 'Printer', priority: 'Kritiek' })
  const t = sb.db.tickets[0]
  t.created_at = '2026-12-21T09:00:00.000Z'; t.due_at = '2026-12-21T13:00:00.000Z' // 14:00 NL

  // Op klant wachten, 2 werkuren later weer verder -> deadline 2 uur later
  await api('PATCH', 'tickets/1/status', 'tok-ict', { status: 'Wacht op klant' })
  assert.ok(t.sla_paused_at)
  t.sla_paused_at = new Date(Date.now() - 2 * 3600 * 1000).toISOString()
  // De pauze moet in werktijd vallen voor een voorspelbare uitkomst: zet hem op ma 10:00-12:00 NL
  t.sla_paused_at = '2026-12-21T09:00:00.000Z'
  const realNow = Date.now
  Date.now = () => Date.parse('2026-12-21T11:00:00.000Z')
  const RealDate = Date
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [Date.now()])) } static now() { return RealDate.parse('2026-12-21T11:00:00.000Z') } }
  await api('PATCH', 'tickets/1/status', 'tok-ict', { status: 'In behandeling' })
  globalThis.Date = RealDate; Date.now = realNow
  assert.equal(t.sla_paused_at, null)
  assert.equal(t.sla_paused_minutes, 120)
  assert.equal(t.due_at, '2026-12-21T15:00:00.000Z') // 16:00 NL

  // Extra vrije dagen: alleen beheerder
  assert.equal((await api('POST', 'days-off', 'tok-ict', { day: '2026-12-21', label: 'x' })).code, 403)
  assert.equal((await api('POST', 'days-off', 'tok-admin', { day: '21-12-2026' })).code, 400)
  // Maandag 21 dec vrij -> deadline schuift naar dinsdag (open tickets herberekend)
  const add = await api('POST', 'days-off', 'tok-admin', { day: '2026-12-21', label: 'Teamdag' })
  assert.equal(add.code, 201); assert.equal(add.body.recalculated, 1)
  assert.ok(t.due_at > '2026-12-22', t.due_at)
  assert.equal((await api('POST', 'days-off', 'tok-admin', { day: '2026-12-21' })).code, 409)
  const list = await api('GET', 'days-off')
  assert.deepEqual(list.body.extra.map(d => [d.day, d.label]), [['2026-12-21', 'Teamdag']])
  assert.ok(list.body.holidays.length >= 14)
  // Verwijderen -> terug naar maandag
  assert.equal((await api('DELETE', `days-off?id=${add.body.id}`, 'tok-admin')).code, 200)
  assert.equal(t.due_at, '2026-12-21T15:00:00.000Z')
})
