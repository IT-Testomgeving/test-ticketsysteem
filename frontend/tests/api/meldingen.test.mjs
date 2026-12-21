import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ADMIN, ICT, MEDEWERKER } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
process.env.SITE_URL = 'https://tickets.test'
const sent = []
let failNext = false
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith('https://api.resend.com')) {
    if (failNext) { failNext = false; return new Response(JSON.stringify({ message: 'domain not verified' }), { status: 403 }) }
    sent.push(JSON.parse(opts.body)); return new Response('{}', { status: 200 })
  }
  throw new Error('onverwachte fetch ' + url)
}
const r = p => import(process.cwd() + p).then(m => m.default)
const tickets = await r('/api/_routes/tickets/index.js')
const status = await r('/api/_routes/tickets/[id]/status.js')
const assign = await r('/api/_routes/tickets/[id]/assign.js')
const comments = await r('/api/_routes/tickets/[id]/comments.js')
const me = await r('/api/_routes/me.js')
const log = await r('/api/_routes/notifications.js')
const byKind = k => sb.db.notifications.filter(n => n.kind === k)

test('e-mailmeldingen', async () => {
  // Uit: niets verstuurd, wel gelogd als 'uit'
  await call(tickets, 'POST', { token: 'tok-mw', body: { title: 'Printer piept' } })
  assert.deepEqual(byKind('created').map(n => [n.email, n.status]).sort(), [['piet@ictmyday.nl', 'uit'], ['thijn@ictmyday.nl', 'uit']])
  assert.equal(sent.length, 0)
  const l0 = await call(log, 'GET', { token: 'tok-admin' })
  assert.deepEqual(l0.body.config, { provider: null, from: '', ready: false, missing: ['MAIL_PROVIDER'] })
  assert.equal((await call(log, 'GET', { token: 'tok-ict' })).code, 403)

  // Aan via Resend
  process.env.MAIL_PROVIDER = 'resend'; process.env.MAIL_FROM = 'Tickets <tickets@ictmyday.nl>'
  assert.deepEqual((await call(log, 'GET', { token: 'tok-admin' })).body.config.missing, ['RESEND_API_KEY'])
  process.env.RESEND_API_KEY = 're_geheim'
  const cfg = (await call(log, 'GET', { token: 'tok-admin' })).body
  assert.equal(cfg.config.ready, true)
  assert.ok(!JSON.stringify(cfg).includes('re_geheim'), 'geen geheimen naar buiten')

  // Toewijzen -> mail naar Piet (niet naar de actor)
  await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: ICT } })
  assert.equal(sent.at(-1).to[0], 'piet@ictmyday.nl')
  assert.match(sent.at(-1).subject, /^Toegewezen aan jou: #1 Printer piept$/)
  assert.ok(sent.at(-1).text.includes('https://tickets.test/#ticket-1'))
  // Zichzelf toewijzen -> geen mail
  const n = sent.length
  await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: ADMIN } })
  assert.equal(sent.length, n)
  await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: ICT } })

  // Status -> mail naar melder (Marie)
  await call(status, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { status: 'Opgelost' } })
  assert.equal(sent.at(-1).to[0], 'marie@ictmyday.nl')
  assert.match(sent.at(-1).subject, /Status gewijzigd naar Opgelost/)

  // Publieke reactie van Piet -> Marie (melder); Piet zelf niet
  const before = sent.length
  await call(comments, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { body: 'Toner vervangen <b>klaar</b>' } })
  assert.deepEqual(sent.slice(before).map(m => m.to[0]), ['marie@ictmyday.nl'])
  assert.ok(sent.at(-1).html.includes('&lt;b&gt;klaar&lt;/b&gt;'), 'HTML ge-escaped')
  // Interne notitie van beheerder -> alleen Piet (toegewezen), nooit Marie
  const b2 = sent.length
  await call(comments, 'POST', { token: 'tok-admin', query: { id: '1' }, body: { body: 'Kosten boeken', internal: true } })
  assert.deepEqual(sent.slice(b2).map(m => m.to[0]), ['piet@ictmyday.nl'])
  // Reactie van Marie -> Piet
  const b3 = sent.length
  await call(comments, 'POST', { token: 'tok-mw', query: { id: '1' }, body: { body: 'Dank je!' } })
  assert.deepEqual(sent.slice(b3).map(m => m.to[0]), ['piet@ictmyday.nl'])

  // Voorkeuren: Piet zet reacties uit
  const m1 = await call(me, 'GET', { token: 'tok-ict' })
  assert.deepEqual(m1.body.notify, { assigned: true, comment: true, status: true, created: true })
  assert.equal((await call(me, 'PATCH', { token: 'tok-ict', body: { notify: { comment: 'nee' } } })).code, 400)
  const m2 = await call(me, 'PATCH', { token: 'tok-ict', body: { notify: { comment: false, onzin: true } } })
  assert.equal(m2.body.notify.comment, false)
  assert.deepEqual(sb.db.profiles.find(p => p.id === ICT).notify, { comment: false })
  const b4 = sent.length
  await call(comments, 'POST', { token: 'tok-mw', query: { id: '1' }, body: { body: 'Nog één ding' } })
  assert.equal(sent.length, b4)
  // Medewerker krijgt nooit 'created'
  assert.equal((await call(me, 'GET', { token: 'tok-mw' })).body.notify.created, false)
  await call(me, 'PATCH', { token: 'tok-mw', body: { notify: { created: true } } })
  assert.equal((await call(me, 'GET', { token: 'tok-mw' })).body.notify.created, false)

  // Mislukte verzending -> gelogd als 'mislukt', actie zelf slaagt
  failNext = true
  const r1 = await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: null } })
  await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: ICT } })
  assert.equal(r1.code, 200)
  const failed = sb.db.notifications.find(x => x.status === 'mislukt')
  assert.ok(failed && /Resend 403: domain not verified/.test(failed.error), JSON.stringify(sb.db.notifications.at(-1)))
  void MEDEWERKER
})
