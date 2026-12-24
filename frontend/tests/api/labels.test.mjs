import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { parseLabels } = await import(process.cwd() + '/api/_lib/labels.js')
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('labels opschonen', () => {
  assert.deepEqual(parseLabels(['  wacht op  levering ', 'Herhaal', 'herhaal', '']).value, ['wacht op levering', 'Herhaal'])
  assert.match(parseLabels('x').error, /lijst/)
  assert.match(parseLabels(['x'.repeat(31)]).error, /30/)
  assert.match(parseLabels(['<script>']).error, /tekens/)
  assert.match(parseLabels(Array.from({ length: 11 }, (_, i) => 'l' + i)).error, /10/)
  assert.deepEqual(parseLabels(['Wi-Fi', 'M365/Teams', 'Ë-mail']).value, ['Wi-Fi', 'M365/Teams', 'Ë-mail'])
})

test('labels zetten en activiteit', async () => {
  const id = (await api('POST', 'tickets', 'tok-ict', { title: 'Printer' })).body.id
  let r = await api('PUT', `tickets/${id}/labels`, 'tok-ict', { labels: ['wacht op levering', 'garantie'] })
  assert.equal(r.code, 200)
  assert.deepEqual(sb.db.tickets.find(t => t.id === id).labels, ['wacht op levering', 'garantie'])
  r = await api('PUT', `tickets/${id}/labels`, 'tok-ict', { labels: ['garantie'] })
  const ev = sb.db.ticket_events.filter(e => e.ticket_id === id && e.type === 'label')
  assert.deepEqual(ev.map(e => [e.old_value, e.new_value]), [[null, 'wacht op levering'], [null, 'garantie'], ['wacht op levering', null]])
  r = await api('PUT', `tickets/${id}/labels`, 'tok-ict', { labels: 'x' })
  assert.equal(r.code, 400)
  r = await api('PUT', 'tickets/999/labels', 'tok-ict', { labels: [] })
  assert.equal(r.code, 404)
  r = await api('PUT', `tickets/${id}/labels`, 'tok-mw', { labels: [] })
  assert.equal(r.code, 403)
})
