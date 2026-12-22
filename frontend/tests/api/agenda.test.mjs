import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT, ADMIN } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { buildIcs } = await import(process.cwd() + '/api/_lib/visits.js')
const api = (method, path, token = 'tok-ict', body, query = {}) => call(router, method, { token, query: { __path: path, ...query }, body })

test('iCal-opbouw', () => {
  const ics = buildIcs({
    name: 'Bezoeken, Piet',
    site: 'https://t.example',
    now: new Date('2026-12-22T10:00:00Z'),
    visits: [{ id: 4, ticket_id: 9, ticket_title: 'Printer; kapot', client_name: 'Bakkerij', starts_at: '2027-01-05T08:30:00.000Z', ends_at: '2027-01-05T10:00:00.000Z', location: 'Dorpsstraat 1, Utrecht', notes: 'Sleutel bij buren\nBellen vooraf', contact: 'Jan (0612)', created_at: '2026-12-22T09:00:00Z' }]
  })
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'))
  assert.match(ics, /X-WR-CALNAME:Bezoeken\\, Piet\r\n/)
  assert.match(ics, /UID:bezoek-4@ictmyday-tickets\r\n/)
  assert.match(ics, /DTSTART:20270105T083000Z\r\nDTEND:20270105T100000Z\r\n/)
  assert.match(ics, /SUMMARY:Bezoek Bakkerij – #9 Printer\\; kapot\r\n/)
  assert.match(ics, /LOCATION:Dorpsstraat 1\\, Utrecht\r\n/)
  assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75), 'regels gevouwen')
  assert.match(ics.replace(/\r\n /g, ''), /DESCRIPTION:Sleutel bij buren\\nBellen vooraf\\nContact: Jan \(0612\)\\nTicket: https:\/\/t.example\/#ticket-9/)
})

test('bezoeken plannen en agendalink', async () => {
  const klant = (await api('POST', 'clients', 'tok-ict', { name: 'Bakkerij', address: 'Dorpsstraat 1' })).body
  const tid = (await api('POST', 'tickets', 'tok-ict', { title: 'Kassa', client_id: klant.id })).body.id

  const bad = async (body, msg) => {
    const r = await api('POST', 'visits', 'tok-ict', body)
    assert.equal(r.code, 400, JSON.stringify(body)); assert.match(r.body.error, msg)
  }
  const ok = { ticket_id: tid, user_id: ICT, starts_at: '2027-01-05T08:30:00Z', ends_at: '2027-01-05T10:00:00Z', location: 'Dorpsstraat 1' }
  await bad({ ...ok, ticket_id: 999 }, /Ticket niet gevonden/)
  await bad({ ...ok, ticket_id: null }, /Kies een ticket/)
  await bad({ ...ok, user_id: 'onbekend' }, /Collega/)
  await bad({ ...ok, starts_at: 'morgen' }, /begin/)
  await bad({ ...ok, ends_at: '2027-01-05T08:00:00Z' }, /na het begin/)
  await bad({ ...ok, ends_at: '2027-01-07T08:00:00Z' }, /24 uur/)

  const v1 = await api('POST', 'visits', 'tok-ict', ok)
  assert.equal(v1.code, 201, JSON.stringify(v1.body))
  assert.equal(v1.body.client_id, klant.id); assert.equal(v1.body.client_name, 'Bakkerij'); assert.equal(v1.body.ticket_title, 'Kassa')
  assert.deepEqual(v1.body.conflicts, [])
  // Overlap voor dezelfde collega: wel opgeslagen, met waarschuwing
  const v2 = await api('POST', 'visits', 'tok-admin', { ...ok, starts_at: '2027-01-05T09:30:00Z', ends_at: '2027-01-05T11:00:00Z' })
  assert.equal(v2.code, 201); assert.equal(v2.body.conflicts.length, 1)
  const v3 = (await api('POST', 'visits', 'tok-admin', { ...ok, user_id: ADMIN, starts_at: '2027-01-12T08:00:00Z', ends_at: '2027-01-12T09:00:00Z' })).body

  // Lijst filteren
  assert.equal((await api('GET', 'visits', 'tok-ict', null, { from: '2027-01-04T00:00:00Z', to: '2027-01-11T00:00:00Z' })).body.length, 2)
  assert.equal((await api('GET', 'visits', 'tok-ict', null, { user_id: ADMIN })).body.length, 1)
  assert.equal((await api('GET', 'visits', 'tok-ict', null, { ticket_id: String(tid) })).body.length, 3)
  assert.equal((await api('GET', 'visits', 'tok-ict', null, { from: 'gisteren' })).code, 400)

  // Verplaatsen en verwijderen staan in de tijdlijn
  const moved = await api('PATCH', `visits/${v2.body.id}`, 'tok-ict', { starts_at: '2027-01-06T09:00:00Z', ends_at: '2027-01-06T10:00:00Z' })
  assert.equal(moved.code, 200); assert.deepEqual(moved.body.conflicts, [])
  assert.equal((await api('PATCH', `visits/${v2.body.id}`, 'tok-ict', { ends_at: '2027-01-06T08:00:00Z' })).code, 400)
  assert.equal((await api('DELETE', `visits/${v3.id}`, 'tok-ict')).code, 200)
  assert.equal((await api('DELETE', `visits/${v3.id}`, 'tok-ict')).code, 404)
  const events = sb.db.ticket_events.filter(e => e.ticket_id === tid).map(e => e.type)
  for (const t of ['visit_planned', 'visit_moved', 'visit_cancelled']) assert.ok(events.includes(t), t)

  // Agendalink: alleen de hash wordt bewaard
  assert.deepEqual((await api('GET', 'calendar/token', 'tok-ict')).body, { active: false, created_at: null, available: true })
  const link = await api('POST', 'calendar/token', 'tok-ict')
  assert.equal(link.code, 201)
  assert.match(link.body.url, /^https:\/\/test-ticketsysteem-frontend\.vercel\.app\/api\/calendar\/[A-Za-z0-9_-]{32}\.ics$/)
  assert.ok(link.body.webcal.startsWith('webcal://'))
  const token = link.body.url.split('/').pop().replace('.ics', '')
  assert.ok(!JSON.stringify(sb.db.calendar_tokens).includes(token))
  assert.equal((await api('GET', 'calendar/token', 'tok-ict')).body.active, true)

  const feed = await api('GET', `calendar/${token}.ics`, null)
  assert.equal(feed.code, 200)
  assert.equal(feed.headers['content-type'], 'text/calendar; charset=utf-8')
  assert.match(feed.raw, /X-WR-CALNAME:ICTmyday bezoeken – Piet/)
  assert.equal((feed.raw.match(/BEGIN:VEVENT/g) || []).length, 2) // eigen bezoeken (v1 en v2), niet die van de beheerder
  assert.equal((await api('GET', 'calendar/nietbestaand-maar-lang-genoeg.ics', null)).code, 404)
  assert.equal((await api('GET', 'calendar/kort', null)).code, 404)

  // Nieuwe link: oude werkt niet meer; uitzetten; inactieve collega: geen feed
  const link2 = (await api('POST', 'calendar/token', 'tok-ict')).body
  assert.equal((await api('GET', `calendar/${token}.ics`, null)).code, 404)
  const token2 = link2.url.split('/').pop()
  assert.equal((await api('GET', `calendar/${token2}`, null)).code, 200)
  sb.db.profiles.find(p => p.id === ICT).active = false
  assert.equal((await api('GET', `calendar/${token2}`, null)).code, 404)
  sb.db.profiles.find(p => p.id === ICT).active = true
  assert.equal((await api('DELETE', 'calendar/token', 'tok-ict')).code, 200)
  assert.equal((await api('GET', `calendar/${token2}`, null)).code, 404)

  // Zonder tabellen
  sb.missingTables.add('visits'); sb.missingTables.add('calendar_tokens')
  assert.deepEqual((await api('GET', 'visits', 'tok-ict')).body, [])
  assert.equal((await api('GET', 'calendar/token', 'tok-ict')).body.available, false)
  sb.missingTables.clear()
})
