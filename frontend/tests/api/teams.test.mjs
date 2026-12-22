import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const teams = await import(process.cwd() + '/api/_lib/teams.js')
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

const posts = []
let failNext = false
globalThis.fetch = async (url, opts) => {
  assert.equal(url, 'https://teams.example/webhook')
  if (failNext) { failNext = false; return new Response('nee', { status: 500 }) }
  posts.push(JSON.parse(opts.body))
  return new Response('', { status: 202 })
}
const lastTitle = () => posts.at(-1).attachments[0].content.body[0].text
const allText = msg => JSON.stringify(msg.attachments[0].content.body)

test('zonder webhook: niets versturen', async () => {
  delete process.env.TEAMS_WEBHOOK_URL
  await api('POST', 'tickets', 'tok-ict', { title: 'Stil', priority: 'Kritiek' })
  assert.equal(posts.length, 0)
  assert.equal((await api('POST', 'teams/test', 'tok-admin')).code, 400)
  assert.deepEqual((await api('GET', 'teams/status', 'tok-admin')).body, { configured: false })
  const cron = await api('POST', 'cron/daily', 'tok-admin')
  assert.equal(cron.body.teams.summary.status, 'overgeslagen')
})

test('Teams-berichten', async () => {
  process.env.TEAMS_WEBHOOK_URL = 'https://teams.example/webhook'
  assert.equal((await api('GET', 'teams/status', 'tok-ict')).code, 403)
  assert.deepEqual((await api('GET', 'teams/status', 'tok-admin')).body, { configured: true })
  assert.equal((await api('POST', 'teams/test', 'tok-admin')).code, 200)
  assert.equal(lastTitle(), '✅ Testbericht van het ticketsysteem')
  assert.equal(posts.at(-1).attachments[0].contentType, 'application/vnd.microsoft.card.adaptive')

  // Nieuw kritiek ticket
  const klant = (await api('POST', 'clients', 'tok-ict', { name: 'Huisarts' })).body
  const n = posts.length
  await api('POST', 'tickets', 'tok-ict', { title: 'Normaal ticket', client_id: klant.id })
  assert.equal(posts.length, n)
  const k = (await api('POST', 'tickets', 'tok-ict', { title: 'Server plat', priority: 'Kritiek', client_id: klant.id })).body.id
  assert.match(lastTitle(), /^🚨 Nieuw kritiek ticket: #\d+ Server plat$/)
  assert.match(allText(posts.at(-1)), /Huisarts/)
  assert.match(allText(posts.at(-1)), /Piet/)
  assert.match(JSON.stringify(posts.at(-1)), new RegExp(`/#ticket-${k}`))

  // Verhoogd naar Kritiek; opnieuw Kritiek opslaan = geen nieuw bericht
  const t2 = (await api('POST', 'tickets', 'tok-ict', { title: 'Mail', client_id: klant.id })).body.id
  await api('PATCH', `tickets/${t2}`, 'tok-ict', { title: 'Mail', description: '', priority: 'Kritiek' })
  assert.match(lastTitle(), /Prioriteit verhoogd naar Kritiek/)
  const m = posts.length
  await api('PATCH', `tickets/${t2}`, 'tok-ict', { title: 'Mail stuk', description: '', priority: 'Kritiek' })
  assert.equal(posts.length, m)

  // Mislukte webhook: ticket wordt toch aangemaakt, fout in het logboek
  failNext = true
  assert.equal((await api('POST', 'tickets', 'tok-ict', { title: 'Toch opgeslagen', priority: 'Kritiek' })).code, 201)
  assert.ok(sb.db.job_runs.some(j => j.job === 'teams' && j.status === 'fout'))

  // SLA: bijna verlopen en verlopen, elk één keer per deadline
  for (const t of sb.db.tickets) Object.assign(t, { sla_alert_due: null, sla_alert_level: null, status: 'Gesloten' })
  const ticket = sb.db.tickets.find(t => t.id === k)
  const now = Date.parse('2027-01-05T10:00:00Z')
  Object.assign(ticket, { status: 'Open', due_at: '2027-01-05T10:30:00.000Z', assigned_to: ICT })
  let r = await teams.checkSlaAlerts({ now })
  assert.equal(r.sent, 1); assert.match(lastTitle(), /^⚠️ SLA verloopt binnen 30 min: #\d+ Server plat$/)
  assert.equal((await teams.checkSlaAlerts({ now })).sent, 0)
  r = await teams.checkSlaAlerts({ now: now + 3600000 })
  assert.equal(r.sent, 1); assert.match(lastTitle(), /^⛔ SLA verlopen/)
  assert.equal((await teams.checkSlaAlerts({ now: now + 7200000 })).sent, 0)
  // Nieuwe deadline (bijv. prioriteit gewijzigd): opnieuw waarschuwen
  ticket.due_at = '2027-01-05T13:30:00.000Z'
  assert.equal((await teams.checkSlaAlerts({ now: now + 3 * 3600000 })).sent, 1)
  // Gepauzeerd of opgelost: niets
  ticket.due_at = '2027-01-05T09:00:00.000Z'; ticket.status = 'Wacht op klant'
  assert.equal((await teams.checkSlaAlerts({ now })).sent, 0)
  ticket.status = 'Open'
  // Zonder kolommen (SQL 21): niets versturen
  const saved = sb.db.tickets.map(t => ({ ...t }))
  for (const t of sb.db.tickets) { delete t.sla_alert_due; delete t.sla_alert_level }
  assert.equal((await teams.checkSlaAlerts({ now })).checked, false)
  sb.db.tickets = saved
  // Via de ticketlijst, hooguit eens per 5 minuten
  Object.assign(sb.db.tickets.find(t => t.id === k), { due_at: new Date(Date.now() - 60000).toISOString(), sla_alert_level: null, sla_alert_due: null })
  teams.resetSlaThrottle()
  const before = posts.length
  await api('GET', 'tickets', 'tok-ict')
  assert.equal(posts.length, before + 1)
  sb.db.tickets.find(t => t.id === k).sla_alert_level = null
  await api('GET', 'tickets', 'tok-ict')
  assert.equal(posts.length, before + 1)

  // Strippenkaart onder nul: één bericht bij het passeren van nul
  await api('POST', `clients/${klant.id}/bundles`, 'tok-admin', { hours: 1, purchase_date: '2026-12-01' })
  const p0 = posts.length
  await api('POST', `tickets/${t2}/time`, 'tok-ict', { work_date: '2026-12-10', minutes: 45 })
  assert.equal(posts.length, p0)
  await api('POST', `tickets/${t2}/time`, 'tok-ict', { work_date: '2026-12-11', minutes: 30, billable: false })
  assert.equal(posts.length, p0)
  await api('POST', `tickets/${t2}/time`, 'tok-ict', { work_date: '2026-12-11', minutes: 30 })
  assert.equal(posts.length, p0 + 1); assert.equal(lastTitle(), '⏳ Strippenkaart op: Huisarts')
  assert.match(allText(posts.at(-1)), /tekort 0,25 uur/)
  await api('POST', `tickets/${t2}/time`, 'tok-ict', { work_date: '2026-12-12', minutes: 30 })
  assert.equal(posts.length, p0 + 1)
})

test('ochtendsamenvatting', async () => {
  process.env.TEAMS_WEBHOOK_URL = 'https://teams.example/webhook'
  const now = new Date('2027-01-05T06:00:00Z') // dinsdag 7:00 NL
  sb.db.tickets = []
  const klant = (await api('POST', 'clients', 'tok-ict', { name: 'Notaris' })).body
  sb.db.tickets.push(
    { id: 901, title: 'Te laat ticket', status: 'Open', priority: 'Hoog', client_id: klant.id, assigned_to: ICT, due_at: '2027-01-04T15:00:00Z' },
    { id: 902, title: 'Vandaag af', status: 'In behandeling', priority: 'Normaal', client_id: null, assigned_to: ICT, due_at: '2027-01-05T14:00:00Z' },
    { id: 903, title: 'Niemand', status: 'Open', priority: 'Laag', client_id: null, assigned_to: null, due_at: '2027-01-09T14:00:00Z' },
    { id: 904, title: 'Klaar', status: 'Gesloten', priority: 'Laag', assigned_to: ICT, due_at: '2027-01-01T14:00:00Z' }
  )
  sb.db.visits = [{ id: 1, ticket_id: 902, client_id: klant.id, user_id: ICT, starts_at: '2027-01-05T09:00:00Z', ends_at: '2027-01-05T10:00:00Z' }]
  sb.db.client_licenses = [{ id: 1, client_id: klant.id, product: 'M365', expires_on: '2027-01-12' }, { id: 2, client_id: klant.id, product: 'Antivirus', expires_on: '2027-01-20' }]

  const msg = await teams.buildDailySummary({ now })
  const text = allText(msg)
  assert.match(text, /Goedemorgen! Overzicht voor dinsdag 5 januari/)
  assert.match(text, /3 open tickets · 1 te laat · 1 niet toegewezen/)
  assert.match(text, /Te laat \(1\)/); assert.match(text, /#901 Te laat ticket – Notaris \(Piet\)/)
  assert.match(text, /Deadline vandaag \(1\)/); assert.match(text, /#902 Vandaag af – 15:00 \(Piet\)/)
  assert.match(text, /\*\*Piet\*\*: 2 open, 1 te laat · bezoeken: 10:00 Notaris/)
  assert.match(text, /M365 \(Notaris\): nog 7 dagen/) // mijlpaal
  assert.doesNotMatch(text, /Antivirus/) // 15 dagen: geen mijlpaal

  // Weekend: niet versturen, tenzij geforceerd
  assert.equal((await teams.sendDailySummary({ now: new Date('2027-01-09T06:00:00Z') })).detail, 'Geen werkdag')
  const before = posts.length
  assert.equal((await teams.sendDailySummary({ now })).status, 'ok')
  assert.equal(posts.length, before + 1)
  const forced = await api('POST', 'teams/summary', 'tok-admin')
  assert.equal(forced.code, 200); assert.equal(forced.body.status, 'ok')
  assert.equal((await api('POST', 'teams/summary', 'tok-ict')).code, 403)
})
