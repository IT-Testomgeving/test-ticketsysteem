import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createMockSupabase, call } from '../helpers/mocksb.mjs'

// Nagebootste TLS-verbindingen per domein
const certs = {
  'voorbeeld.nl': { valid_to: 'Jan 10 12:00:00 2027 GMT', issuer: { O: "Let's Encrypt" }, authorized: true },
  'oud.nl': { valid_to: 'Dec 01 12:00:00 2026 GMT', issuer: { CN: 'R3' }, authorized: false, authorizationError: 'CERT_HAS_EXPIRED' },
  'fout.nl': { error: 'ENOTFOUND' },
  'traag.nl': { timeout: true }
}
const connections = []
function connect(opts, onSecure) {
  connections.push(opts)
  const s = new EventEmitter()
  const c = certs[opts.servername]
  Object.assign(s, { end() {}, destroy() {}, getPeerCertificate: () => ({ valid_to: c.valid_to, issuer: c.issuer }), authorized: c?.authorized, authorizationError: c?.authorizationError })
  setImmediate(() => {
    if (!c || c.error) s.emit('error', Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }))
    else if (c.timeout) s.emit('timeout')
    else onSecure()
  })
  return s
}
mock.module('node:tls', { defaultExport: { connect }, namedExports: { connect } })

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { normalizeDomain, expiringItems } = await import(process.cwd() + '/api/_lib/expiry.js')
const api = (method, path, token = 'tok-ict', body, query = {}) => call(router, method, { token, query: { __path: path, ...query }, body })

test('domeinnamen opschonen', () => {
  assert.equal(normalizeDomain('https://WWW.Voorbeeld.nl/contact?x=1'), 'www.voorbeeld.nl')
  assert.equal(normalizeDomain('voorbeeld.nl.'), 'voorbeeld.nl')
  assert.equal(normalizeDomain('mail.voorbeeld.co.uk:8443'), 'mail.voorbeeld.co.uk')
  for (const bad of ['', 'localhost', 'voor beeld.nl', '-a.nl', 'a-.nl', '1.2.3.4', 'x'.repeat(64) + '.nl']) assert.equal(normalizeDomain(bad), null, bad)
})

test('licenties, domeinen, SSL en verloopt binnenkort', async () => {
  const klant = (await api('POST', 'clients', 'tok-ict', { name: 'Kapsalon' })).body
  const oud = (await api('POST', 'clients', 'tok-ict', { name: 'Gearchiveerd' })).body

  // Licenties
  assert.equal((await api('POST', `clients/${klant.id}/licenses`, 'tok-ict', { product: '' })).code, 400)
  assert.equal((await api('POST', `clients/${klant.id}/licenses`, 'tok-ict', { product: 'M365', quantity: 0 })).code, 400)
  assert.equal((await api('POST', `clients/${klant.id}/licenses`, 'tok-ict', { product: 'M365', expires_on: '31-01-2027' })).code, 400)
  assert.equal((await api('POST', `clients/999/licenses`, 'tok-ict', { product: 'M365' })).code, 404)
  const m365 = await api('POST', `clients/${klant.id}/licenses`, 'tok-ict', { product: 'Microsoft 365 Business Standard', supplier: 'Pax8', quantity: '5', expires_on: '2027-01-15', auto_renew: true })
  assert.equal(m365.code, 201); assert.equal(m365.body.quantity, 5)
  await api('POST', `clients/${klant.id}/licenses`, 'tok-ict', { product: 'Antivirus', expires_on: '2027-06-01' }) // ver weg
  await api('POST', `clients/${klant.id}/licenses`, 'tok-ict', { product: 'Back-up', expires_on: '2026-12-01' }) // verlopen
  await api('POST', `clients/${klant.id}/licenses`, 'tok-ict', { product: 'Zonder datum' })
  await api('POST', `clients/${oud.id}/licenses`, 'tok-ict', { product: 'Oude klant', expires_on: '2026-12-25' })
  await api('PATCH', `clients/${oud.id}`, 'tok-ict', { active: false })
  const upd = await api('PATCH', `licenses/${m365.body.id}`, 'tok-ict', { quantity: 6 })
  assert.equal(upd.body.quantity, 6); assert.equal(upd.body.product, 'Microsoft 365 Business Standard')
  assert.equal((await api('PATCH', `licenses/999`, 'tok-ict', { quantity: 6 })).code, 404)
  assert.equal((await api('GET', `clients/${klant.id}/licenses`, 'tok-ict')).body.length, 4)

  // Domeinen: wordt meteen gecontroleerd
  assert.equal((await api('POST', `clients/${klant.id}/domains`, 'tok-ict', { domain: 'geen domein' })).code, 400)
  const d1 = await api('POST', `clients/${klant.id}/domains`, 'tok-ict', { domain: 'https://Voorbeeld.nl/', registrar: 'TransIP', expires_on: '2027-01-05' })
  assert.equal(d1.code, 201, JSON.stringify(d1.body))
  assert.equal(d1.body.domain, 'voorbeeld.nl')
  assert.equal(d1.body.ssl_expires_at, '2027-01-10T12:00:00.000Z'); assert.equal(d1.body.ssl_issuer, "Let's Encrypt"); assert.equal(d1.body.ssl_error, null)
  assert.equal(connections.at(-1).rejectUnauthorized, false); assert.equal(connections.at(-1).port, 443)
  assert.equal((await api('POST', `clients/${klant.id}/domains`, 'tok-ict', { domain: 'voorbeeld.nl' })).code, 409)
  const d2 = (await api('POST', `clients/${klant.id}/domains`, 'tok-ict', { domain: 'oud.nl' })).body
  assert.equal(d2.ssl_error, 'Certificaat is verlopen')
  const d3 = (await api('POST', `clients/${klant.id}/domains`, 'tok-ict', { domain: 'fout.nl' })).body
  assert.equal(d3.ssl_error, 'Domein niet gevonden'); assert.equal(d3.ssl_expires_at, null)
  const d4 = (await api('POST', `clients/${klant.id}/domains`, 'tok-ict', { domain: 'traag.nl', ssl_check: false })).body
  assert.equal(d4.ssl_checked_at, null) // niet gecontroleerd
  assert.equal((await api('PATCH', `domains/${d4.id}`, 'tok-ict', { domain: 'voorbeeld.nl' })).code, 409)
  await api('PATCH', `domains/${d4.id}`, 'tok-ict', { ssl_check: true })
  const check = await api('POST', `domains/${d4.id}/check`, 'tok-ict')
  assert.equal(check.body.ssl_error, 'Geen antwoord (time-out)')

  // Garantie op apparaten
  sb.db.assets = [
    { id: 1, client_id: klant.id, type: 'Laptop', brand_model: 'HP 840', asset_tag: 'KS-01', warranty_until: '2027-01-02', status: 'In gebruik' },
    { id: 2, client_id: klant.id, type: 'Printer', brand_model: 'Brother', asset_tag: null, warranty_until: '2027-01-02', status: 'Afgeschreven' }
  ]

  const items = await expiringItems({ today: '2026-12-22' })
  assert.deepEqual(items.map(i => [i.kind, i.label, i.days_left]), [
    ['ssl', 'fout.nl', null],
    ['ssl', 'traag.nl', null],
    ['licentie', 'Back-up', -21],
    ['ssl', 'oud.nl', -21],
    ['garantie', 'Laptop HP 840 (KS-01)', 11],
    ['domein', 'voorbeeld.nl', 14],
    ['ssl', 'voorbeeld.nl', 19],
    ['licentie', 'Microsoft 365 Business Standard (6x)', 24]
  ])
  assert.equal(items[0].client_name, 'Kapsalon'); assert.equal(items.at(-1).auto_renew, true)
  assert.equal((await expiringItems({ today: '2026-12-22', days: 0 })).length, 4)

  const viaApi = await api('GET', 'expiring', 'tok-ict', null, { days: '60' })
  assert.equal(viaApi.code, 200); assert.equal(viaApi.body.days, 60)
  assert.equal((await api('GET', 'expiring', 'tok-ict', null, { days: 'veel' })).code, 400)

  // Dagelijkse taak controleert alle domeinen met SSL-controle
  const before = connections.length
  const run = await api('POST', 'cron/daily', 'tok-admin')
  assert.equal(run.body.ssl.status, 'ok')
  assert.match(run.body.ssl.detail, /^4 gecontroleerd, 3 met een probleem$/)
  assert.equal(connections.length - before, 4)

  // Verwijderen
  assert.equal((await api('DELETE', `domains/${d3.id}`, 'tok-ict')).code, 200)
  assert.equal((await api('DELETE', `domains/${d3.id}`, 'tok-ict')).code, 404)
  assert.equal((await api('DELETE', `licenses/${m365.body.id}`, 'tok-ict')).code, 200)

  // Zonder tabellen: overgeslagen, geen crash
  sb.missingTables.add('client_domains'); sb.missingTables.add('client_licenses')
  const run2 = await api('POST', 'cron/daily', 'tok-admin')
  assert.equal(run2.body.ssl.status, 'overgeslagen')
  assert.equal((await api('GET', 'expiring', 'tok-ict')).code, 200)
  sb.missingTables.clear()
})
