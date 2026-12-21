import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body, headers) => call(router, method, {
  token, query: { __path: path.split('?')[0], ...Object.fromEntries(new URLSearchParams(path.split('?')[1] || '')) }, body, headers })

// Nagebootste GitHub-API
const gh = { private: true, files: {}, puts: [] }
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url)
  if (u.hostname !== 'api.github.com') throw new Error('onverwacht: ' + url)
  assert.equal(opts.headers.Authorization, 'Bearer ghp_test')
  if (u.pathname === '/repos/IT-Testomgeving/backups') return new Response(JSON.stringify({ private: gh.private }), { status: 200 })
  const m = u.pathname.match(/^\/repos\/IT-Testomgeving\/backups\/contents\/(.+)$/)
  if (m && (opts.method || 'GET') === 'GET') {
    return gh.files[m[1]] ? new Response(JSON.stringify({ sha: 'abc' }), { status: 200 }) : new Response('{}', { status: 404 })
  }
  if (m && opts.method === 'PUT') {
    const body = JSON.parse(opts.body)
    gh.puts.push({ path: m[1], sha: body.sha, json: JSON.parse(Buffer.from(body.content, 'base64').toString()) })
    gh.files[m[1]] = true
    return new Response('{}', { status: 201 })
  }
  return new Response('{}', { status: 404 })
}

test('back-up', async () => {
  await api('POST', 'clients', 'tok-ict', { name: 'Bakkerij' })
  await api('POST', 'tickets', 'tok-ict', { title: 'Kassa', client_id: 1 })

  // Export alleen voor beheerders
  assert.equal((await api('GET', 'backup/export', 'tok-ict')).code, 403)
  const exp = await api('GET', 'backup/export', 'tok-admin')
  assert.equal(exp.code, 200)
  assert.equal(exp.body.data.tickets.length, 1); assert.equal(exp.body.data.clients[0].name, 'Bakkerij')
  assert.equal(exp.body.meta.counts.tickets, 1)
  assert.match(exp.headers['content-disposition'], /attachment; filename="ticketsysteem-\d{4}-\d{2}-\d{2}\.json"/)
  assert.deepEqual((await api('GET', 'backup/export?status=1', 'tok-admin')).body, { repo: '', configured: false })

  // Paginering: meer dan 1000 regels
  for (let i = 0; i < 1500; i++) sb.db.ticket_events.push({ id: 10000 + i, ticket_id: 1, type: 'x' })
  assert.equal((await api('GET', 'backup/export', 'tok-admin')).body.data.ticket_events.length, sb.db.ticket_events.length)

  // Dagelijkse run zonder instelling: overgeslagen
  const r0 = await api('POST', 'cron/daily', 'tok-admin')
  assert.equal(r0.body.backup.status, 'overgeslagen')

  // Met instelling: schrijft naar GitHub
  process.env.BACKUP_GITHUB_REPO = 'IT-Testomgeving/backups'; process.env.BACKUP_GITHUB_TOKEN = 'ghp_test'
  const r1 = await api('POST', 'cron/daily', 'tok-admin')
  assert.equal(r1.body.backup.status, 'ok', JSON.stringify(r1.body))
  assert.equal(gh.puts.length, 1)
  assert.match(gh.puts[0].path, /^backups\/\d{4}\/\d{2}\/ticketsysteem-\d{4}-\d{2}-\d{2}\.json$/)
  assert.equal(gh.puts[0].sha, undefined)
  assert.equal(gh.puts[0].json.data.clients[0].name, 'Bakkerij')
  // Tweede run dezelfde dag: overschrijft met sha
  await api('POST', 'cron/daily', 'tok-admin')
  assert.equal(gh.puts[1].sha, 'abc')

  // Openbare repo: geweigerd
  gh.private = false
  const r2 = await api('POST', 'cron/daily', 'tok-admin')
  assert.equal(r2.body.backup.ok, false); assert.match(r2.body.backup.error, /openbaar; back-up geweigerd/)
  assert.equal(gh.puts.length, 2)
  const log = await api('GET', 'cron/log', 'tok-admin')
  assert.ok(log.body.items.some(i => i.job === 'backup' && i.status === 'fout'))
  assert.ok(!JSON.stringify(log.body).includes('ghp_test'), 'token niet in logboek')
})
