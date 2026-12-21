import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })
const { computeStats } = await import(process.cwd() + '/src/stats.js')

test('klanttevredenheid', async () => {
  await api('POST', 'tickets', 'tok-ict', { title: 'Mail werkt niet' })
  // Nog open -> niet toegestaan
  assert.equal((await api('PATCH', 'tickets/1/satisfaction', 'tok-ict', { rating: 'positief' })).code, 400)
  await api('PATCH', 'tickets/1/status', 'tok-ict', { status: 'Opgelost' })
  assert.equal((await api('PATCH', 'tickets/1/satisfaction', 'tok-ict', { rating: 'super' })).code, 400)
  assert.equal((await api('PATCH', 'tickets/1/satisfaction', null, { rating: 'positief' })).code, 401)
  assert.equal((await api('PATCH', 'tickets/1/satisfaction', 'tok-ict', { rating: 'positief', comment: ' Snel opgelost! ' })).code, 200)
  const t = sb.db.tickets[0]
  assert.deepEqual([t.satisfaction, t.satisfaction_comment, t.satisfaction_by, t.status], ['positief', 'Snel opgelost!', ICT, 'Opgelost'])
  // Negatief + heropenen
  assert.equal((await api('PATCH', 'tickets/1/satisfaction', 'tok-ict', { rating: 'negatief', comment: 'Werkt weer niet', reopen: true })).code, 200)
  assert.deepEqual([t.satisfaction, t.status, t.resolved_at], ['negatief', 'Open', null])
  assert.ok(sb.db.ticket_events.some(e => e.type === 'satisfaction' && e.old_value === 'positief' && e.new_value === 'negatief'))
  assert.ok(sb.db.ticket_events.some(e => e.type === 'status' && e.new_value === 'Open' && e.old_value === 'Opgelost'))
  // Wissen
  await api('PATCH', 'tickets/1/status', 'tok-ict', { status: 'Gesloten' })
  assert.equal((await api('PATCH', 'tickets/1/satisfaction', 'tok-ict', { rating: null })).code, 200)
  assert.equal(t.satisfaction, null)

  // Statistieken
  const now = Date.parse('2026-12-21T12:00:00Z')
  const T = [
    { id: 1, status: 'Opgelost', client_id: 1, created_at: '2026-12-10T09:00:00Z', resolved_at: '2026-12-11T09:00:00Z', satisfaction: 'positief' },
    { id: 2, status: 'Gesloten', client_id: 1, created_at: '2026-12-10T09:00:00Z', resolved_at: '2026-12-11T09:00:00Z', satisfaction: 'negatief' },
    { id: 3, status: 'Opgelost', client_id: 2, created_at: '2026-12-10T09:00:00Z', resolved_at: '2026-12-11T09:00:00Z', satisfaction: 'positief' },
    { id: 4, status: 'Opgelost', client_id: 2, created_at: '2026-12-10T09:00:00Z', resolved_at: '2026-12-11T09:00:00Z' }
  ]
  const s = computeStats(T, { days: 30, now, clientName: id => ({ 1: 'Bakkerij', 2: 'Tandarts' })[id] })
  assert.deepEqual(s.satisfaction, { rated: 3, positive: 2, score: 67 })
  assert.deepEqual(s.satisfactionByClient.map(r => [r.label, r.value, r.positive, r.negative]), [['Bakkerij', 50, 1, 1], ['Tandarts', 100, 1, 0]])
})
