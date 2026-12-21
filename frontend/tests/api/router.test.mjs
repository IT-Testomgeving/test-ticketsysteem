import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'
const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { ROUTES } = await import(process.cwd() + '/api/router.js')

test('router en Vercel-limiet', async () => {
  // Max. 12 functies op Hobby: alles buiten mappen/bestanden met _ telt als functie.
  const fns = []
  const walk = d => fs.readdirSync(d).forEach(e => { if (e.startsWith('_') || e.startsWith('.')) return; const p = path.join(d, e); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && fns.push(p) })
  walk(path.join(process.cwd(), 'api'))
  assert.deepEqual(fns.map(f => path.relative(process.cwd(), f)), ['api/router.js'])
  // Elk routebestand zit in de router
  const files = []
  const walk2 = d => fs.readdirSync(d).forEach(e => { const p = path.join(d, e); fs.statSync(p).isDirectory() ? walk2(p) : files.push(p) })
  walk2(path.join(process.cwd(), 'api/_routes'))
  assert.equal(files.length, ROUTES.length)

  assert.equal((await call(router, 'GET', { query: { __path: 'health' } })).body.status, 'online')
  assert.equal((await call(router, 'GET', { query: { __path: 'bestaat/niet' } })).code, 404)
  assert.equal((await call(router, 'GET', { query: {} })).code, 404)
  assert.equal((await call(router, 'POST', { token: 'tok-ict', query: { __path: 'tickets' }, body: { title: 'Via router' } })).code, 201)
  // Pad-parameter wint van querystring
  const d = await call(router, 'GET', { token: 'tok-ict', query: { __path: 'tickets/1', id: '999' } })
  assert.equal(d.code, 200); assert.equal(d.body.ticket.title, 'Via router')
  assert.equal((await call(router, 'PATCH', { token: 'tok-ict', query: { __path: 'tickets/1/status' }, body: { status: 'Opgelost' } })).code, 200)
  assert.equal(sb.db.tickets[0].status, 'Opgelost')
  // Array-variant van __path
  assert.equal((await call(router, 'GET', { token: 'tok-ict', query: { __path: ['tickets', '1'] } })).code, 200)
})
