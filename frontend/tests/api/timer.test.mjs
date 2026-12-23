import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('timer', async () => {
  const t1 = (await api('POST', 'tickets', 'tok-ict', { title: 'Printer' })).body.id
  const t2 = (await api('POST', 'tickets', 'tok-ict', { title: 'Wifi' })).body.id
  assert.deepEqual((await api('GET', 'timer')).body, { timer: null, available: true })
  assert.equal((await api('POST', 'timer/stop')).code, 404)
  assert.equal((await api('POST', 'timer', 'tok-ict', { ticket_id: 999 })).code, 404)

  const start = await api('POST', 'timer', 'tok-ict', { ticket_id: t1 })
  assert.equal(start.code, 201); assert.equal(start.body.timer.ticket_id, t1); assert.equal(start.body.stopped, null)
  // Nogmaals starten op hetzelfde ticket: niets verandert
  assert.equal((await api('POST', 'timer', 'tok-ict', { ticket_id: t1 })).code, 200)

  // 25 minuten later starten op een ander ticket: de eerste wordt geboekt
  sb.db.timers[0].started_at = new Date(Date.now() - 25 * 60000 - 5000).toISOString()
  const sw = await api('POST', 'timer', 'tok-ict', { ticket_id: t2 })
  assert.equal(sw.body.stopped.minutes, 26)
  assert.equal(sb.db.timers.length, 1); assert.equal(sb.db.timers[0].ticket_id, t2)
  let e = sb.db.time_entries.at(-1)
  assert.equal(e.ticket_id, t1); assert.equal(e.minutes, 26); assert.equal(e.description, 'Timer'); assert.equal(e.user_id, ICT)

  // Een timer per persoon: de beheerder heeft zijn eigen
  await api('POST', 'timer', 'tok-admin', { ticket_id: t1 })
  assert.equal(sb.db.timers.length, 2)
  assert.equal((await api('GET', 'timer', 'tok-ict')).body.timer.ticket_id, t2)

  // Stoppen met omschrijving; minimaal 1 minuut
  assert.equal((await api('POST', 'timer/stop', 'tok-ict', { billable: 'ja' })).code, 400)
  const stop = await api('POST', 'timer/stop', 'tok-ict', { description: 'Router herstart', billable: false })
  assert.equal(stop.code, 200); assert.equal(stop.body.minutes, 1)
  e = sb.db.time_entries.at(-1)
  assert.equal(e.description, 'Router herstart'); assert.equal(e.billable, false)
  assert.equal((await api('GET', 'timer', 'tok-ict')).body.timer, null)

  // Langer dan 24 uur: afgekapt
  sb.db.timers.find(t => t.user_id !== ICT).started_at = new Date(Date.now() - 30 * 3600000).toISOString()
  const capped = await api('POST', 'timer/stop', 'tok-admin')
  assert.equal(capped.body.minutes, 1440); assert.equal(capped.body.capped, true)

  // Weggooien
  await api('POST', 'timer', 'tok-ict', { ticket_id: t1 })
  const before = sb.db.time_entries.length
  assert.equal((await api('DELETE', 'timer', 'tok-ict')).code, 200)
  assert.equal(sb.db.time_entries.length, before)
  assert.equal(sb.db.timers.length, 0)

  sb.missingTables.add('timers')
  assert.deepEqual((await api('GET', 'timer', 'tok-ict')).body, { timer: null, available: false })
  sb.missingTables.delete('timers')
})
