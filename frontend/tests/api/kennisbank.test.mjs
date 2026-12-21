import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })
const { suggestArticles, searchArticles, words } = await import(process.cwd() + '/src/kbSearch.js')

test('zoeken en suggesties', () => {
  const A = [
    { id: 1, title: 'Outlook vraagt steeds om wachtwoord', body: 'Credential manager legen', category: 'Software', tags: 'outlook, m365' },
    { id: 2, title: 'Printer offline na stroomstoring', body: 'IP-adres controleren', category: 'Printer', tags: 'hp, netwerk' },
    { id: 3, title: 'VPN verbinding', body: 'Forticlient opnieuw installeren', category: 'Netwerk', tags: null }
  ]
  assert.deepEqual(words('De printer werkt niet!'), ['printer'])
  assert.deepEqual(suggestArticles(A, { title: 'Outlook blijft om wachtwoord vragen', description: '' }).map(a => a.id), [1])
  assert.deepEqual(suggestArticles(A, { title: 'Printer HP doet niks', category: 'Printer' }).map(a => a.id), [2])
  assert.deepEqual(suggestArticles(A, { title: 'Koffieapparaat kapot' }), [])
  assert.deepEqual(searchArticles(A, 'forticlient').map(a => a.id), [3])
  assert.deepEqual(searchArticles(A, '', 'Printer').map(a => a.id), [2])
  assert.deepEqual(searchArticles(A, 'm365').map(a => a.id), [1])
})

test('kennisbank via de API', async () => {
  assert.equal((await api('POST', 'kb', 'tok-ict', { title: '', body: 'x' })).code, 400)
  assert.equal((await api('POST', 'kb', 'tok-ict', { title: 'X', body: 'x', category: 'Bestaat niet' })).code, 400)
  assert.equal((await api('POST', 'kb', null, { title: 'X', body: 'x' })).code, 401)
  const a = await api('POST', 'kb', 'tok-ict', { title: ' Outlook wachtwoord ', body: '# Oplossing\n- stap', category: 'Software', tags: 'Outlook, M365, outlook' })
  assert.equal(a.code, 201)
  assert.deepEqual([a.body.title, a.body.tags, a.body.created_by], ['Outlook wachtwoord', 'outlook, m365', ICT])
  assert.equal((await api('PATCH', `kb/${a.body.id}`, 'tok-admin', { body: 'Nieuwe tekst' })).code, 200)
  assert.equal(sb.db.kb_articles[0].body, 'Nieuwe tekst')
  assert.equal((await api('GET', 'kb')).body.length, 1)
  // Verwijderen: alleen auteur of beheerder
  const b = await api('POST', 'kb', 'tok-admin', { title: 'Server', body: 'x' })
  assert.equal((await api('DELETE', `kb/${b.body.id}`, 'tok-ict')).code, 403)
  assert.equal((await api('DELETE', `kb/${a.body.id}`, 'tok-ict')).code, 200)
  assert.equal((await api('DELETE', `kb/${b.body.id}`, 'tok-admin')).code, 200)
  assert.equal((await api('DELETE', `kb/${b.body.id}`, 'tok-admin')).code, 404)
})
