import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('opgeslagen weergaven', async () => {
  const config = { status: 'Open', search: 'printer', sort: 'prioriteit', filters: { view: 'mij', priority: 'Kritiek', category: '', assignee: '', client: '3' }, layout: 'bord', extra: 'weg' }
  const bad = async (body, msg, code = 400, token = 'tok-ict') => {
    const r = await api('POST', 'views', token, body)
    assert.equal(r.code, code, JSON.stringify(body)); assert.match(r.body.error, msg)
  }
  await bad({ name: '', config }, /Naam/)
  await bad({ name: 'x', config: null }, /Ongeldige weergave/)
  await bad({ name: 'x', config: { ...config, status: 'Weg' } }, /status/)
  await bad({ name: 'x', config: { ...config, sort: 'random' } }, /sortering/)
  await bad({ name: 'x', config: { ...config, filters: { view: 'hack' } } }, /weergave/)
  await bad({ name: 'x', config: { ...config, layout: 'tabel' } }, /indeling/)
  await bad({ name: 'Team', config, shared: true }, /Alleen beheerders/, 403)

  const mine = await api('POST', 'views', 'tok-ict', { name: 'Mijn kritieke', config })
  assert.equal(mine.code, 201); assert.equal(mine.body.mine, true); assert.equal(mine.body.shared, false)
  assert.equal(mine.body.config.extra, undefined); assert.equal(mine.body.config.filters.client, '3')
  await bad({ name: 'mijn KRITIEKE', config }, /al een weergave/, 409)
  const shared = await api('POST', 'views', 'tok-admin', { name: 'Wacht op klant', config: { status: 'Wacht op klant' }, shared: true })
  assert.equal(shared.code, 201); assert.equal(shared.body.config.filters.view, 'alle')
  await api('POST', 'views', 'tok-admin', { name: 'Privé admin', config: {} })

  // ICT ziet eigen + gedeelde, niet de privé van de beheerder
  const list = (await api('GET', 'views', 'tok-ict')).body
  assert.deepEqual(list.map(v => [v.name, v.mine]), [['Mijn kritieke', true], ['Wacht op klant', false]])
  assert.equal((await api('GET', 'views', 'tok-admin')).body.length, 2)

  // Wijzigen en verwijderen: eigen wel, gedeeld alleen beheerder, privé van een ander niet zichtbaar
  assert.equal((await api('PATCH', `views/${mine.body.id}`, 'tok-ict', { name: 'Kritiek van mij' })).body.name, 'Kritiek van mij')
  assert.equal((await api('PATCH', `views/${mine.body.id}`, 'tok-ict', {})).code, 400)
  assert.equal((await api('PATCH', `views/${shared.body.id}`, 'tok-ict', { name: 'x' })).code, 403)
  assert.equal((await api('DELETE', `views/${shared.body.id}`, 'tok-ict')).code, 403)
  assert.equal((await api('DELETE', `views/${mine.body.id}`, 'tok-admin')).code, 404)
  assert.equal((await api('PATCH', `views/${shared.body.id}`, 'tok-admin', { config: { status: 'Open' } })).body.config.status, 'Open')
  assert.equal((await api('DELETE', `views/${mine.body.id}`, 'tok-ict')).code, 200)
  assert.equal((await api('DELETE', `views/${shared.body.id}`, 'tok-admin')).code, 200)

  sb.missingTables.add('saved_views')
  assert.deepEqual((await api('GET', 'views', 'tok-ict')).body, [])
  sb.missingTables.delete('saved_views')
})
