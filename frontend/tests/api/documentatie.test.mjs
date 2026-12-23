import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { looksLikeSecret } = await import(process.cwd() + '/api/_lib/docs.js')
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

sb.db.clients = [{ id: 1, name: 'Bakkerij De Korrel', active: true }]

test('wachtwoorden herkennen', () => {
  for (const t of ['wachtwoord: Geheim123', 'pw=abc', 'Password : x', 'WW: zomer2026', 'wifi-sleutel: abcd']) assert.ok(looksLikeSecret(t), t)
  for (const t of ['Wachtwoord staat in Bitwarden', 'Ubiquiti router', 'pw in kluis', 'Gebruik password manager']) assert.ok(!looksLikeSecret(t), t)
})

test('vaste gegevens opslaan en ophalen', async () => {
  let r = await api('GET', 'clients/1/docs')
  assert.equal(r.code, 200)
  assert.equal(r.body.fields.isp, null)
  assert.deepEqual(r.body.pages, [])

  r = await api('PUT', 'clients/1/docs', 'tok-ict', { isp: ' KPN Zakelijk ', ip_range: '192.168.10.0/24', wifi_name: 'Korrel-Kantoor' })
  assert.equal(r.code, 200)
  assert.equal(r.body.fields.isp, 'KPN Zakelijk')
  assert.equal(sb.db.client_docs.length, 1)
  assert.equal(sb.db.client_docs[0].updated_by, ICT)

  // Tweede keer: zelfde rij bijwerken, andere velden blijven staan
  r = await api('PUT', 'clients/1/docs', 'tok-ict', { router: 'Ubiquiti UDM Pro' })
  assert.equal(sb.db.client_docs.length, 1)
  assert.equal(r.body.fields.isp, 'KPN Zakelijk')
  assert.equal(r.body.fields.router, 'Ubiquiti UDM Pro')

  r = await api('PUT', 'clients/1/docs', 'tok-ict', { wifi_name: 'Korrel, wachtwoord: brood2026' })
  assert.equal(r.code, 400)
  assert.match(r.body.error, /wachtwoord/)
  r = await api('PUT', 'clients/1/docs', 'tok-ict', { gateway: 'x'.repeat(61) })
  assert.equal(r.code, 400)
  r = await api('GET', 'clients/99/docs')
  assert.equal(r.code, 404)
  r = await api('GET', 'clients/1/docs', null)
  assert.equal(r.code, 401)
})

test('pagina\'s, leveranciers en wachtwoordverwijzingen', async () => {
  let r = await api('POST', 'clients/1/doc-pages', 'tok-ict', { title: 'Back-upprocedure', body: 'Elke nacht naar de NAS.' })
  assert.equal(r.code, 201)
  const pageId = r.body.id
  assert.equal(r.body.updated_by, ICT)
  r = await api('POST', 'clients/1/doc-pages', 'tok-ict', { title: '' })
  assert.equal(r.code, 400)
  r = await api('GET', `doc-pages/${pageId}`)
  assert.equal(r.body.body, 'Elke nacht naar de NAS.')
  r = await api('PATCH', `doc-pages/${pageId}`, 'tok-admin', { body: 'Elke nacht naar de NAS en de cloud.' })
  assert.equal(r.code, 200)
  assert.equal(r.body.title, 'Back-upprocedure')

  r = await api('POST', 'clients/1/suppliers', 'tok-ict', { name: 'KPN', supplies: 'Internet en telefonie', email: 'zakelijk@kpn.example', portal_url: 'https://mijn.kpn.example' })
  assert.equal(r.code, 201)
  r = await api('POST', 'clients/1/suppliers', 'tok-ict', { name: 'X', email: 'geen-mail' })
  assert.equal(r.code, 400)
  r = await api('POST', 'clients/1/suppliers', 'tok-ict', { name: 'X', portal_url: 'javascript:alert(1)' })
  assert.equal(r.code, 400)

  r = await api('POST', 'clients/1/password-refs', 'tok-ict', { name: 'Router admin', vault: 'Bitwarden', location: 'Klanten › De Korrel › Router' })
  assert.equal(r.code, 201)
  const refId = r.body.id
  r = await api('POST', 'clients/1/password-refs', 'tok-ict', { name: 'Wifi', vault: 'Bitwarden', notes: 'ww: brood' })
  assert.equal(r.code, 400)
  r = await api('POST', 'clients/1/password-refs', 'tok-ict', { name: 'Wifi' })
  assert.equal(r.code, 400)
  assert.match(r.body.error, /Kluis/)

  r = await api('GET', 'clients/1/docs')
  assert.deepEqual(r.body.pages.map(p => p.title), ['Back-upprocedure'])
  assert.equal(r.body.pages[0].body, undefined)
  assert.equal(r.body.suppliers.length, 1)
  assert.equal(r.body.password_refs.length, 1)

  r = await api('DELETE', `password-refs/${refId}`)
  assert.equal(r.code, 200)
  assert.equal(sb.db.client_password_refs.length, 0)
})
