import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

test('tickets samenvoegen', async () => {
  const a = (await api('POST', 'tickets', 'tok-ict', { title: 'Printer kapot', checklist: ['Toner'] })).body.id
  const b = (await api('POST', 'tickets', 'tok-ict', { title: 'Printer doet niks', checklist: ['Papier', 'Kabel'] })).body.id
  const c = (await api('POST', 'tickets', 'tok-ict', { title: 'Ander ticket' })).body.id

  await api('POST', `tickets/${b}/comments`, 'tok-ict', { body: 'Klant gebeld', kind: 'gebeld' })
  await api('POST', `tickets/${b}/time`, 'tok-ict', { work_date: '2026-12-20', minutes: 30 })
  sb.db.ticket_attachments.push({ id: 1, ticket_id: b, file_name: 'foto.png', path: 'x/foto.png', size: 10 })
  sb.db.assets = [{ id: 7, type: 'Printer', brand_model: 'HP' }, { id: 8, type: 'Laptop', brand_model: 'Dell' }]
  sb.db.ticket_assets = [{ ticket_id: b, asset_id: 7 }, { ticket_id: b, asset_id: 8 }, { ticket_id: a, asset_id: 7 }]
  await api('POST', `tickets/${b}/links`, 'tok-ict', { linked_ticket_id: c, kind: 'gerelateerd' })
  await api('POST', `tickets/${b}/links`, 'tok-ict', { linked_ticket_id: a, kind: 'gerelateerd' })
  sb.db.visits = [{ id: 3, ticket_id: b, user_id: ICT, starts_at: '2027-01-05T09:00:00Z', ends_at: '2027-01-05T10:00:00Z' }]
  sb.db.timers = [{ user_id: ICT, ticket_id: b, started_at: new Date().toISOString() }]

  assert.equal((await api('POST', `tickets/${b}/merge`, 'tok-ict', {})).code, 400)
  assert.equal((await api('POST', `tickets/${b}/merge`, 'tok-ict', { into: b })).code, 400)
  assert.equal((await api('POST', `tickets/${b}/merge`, 'tok-ict', { into: 999 })).code, 404)

  const r = await api('POST', `tickets/${b}/merge`, 'tok-ict', { into: a })
  assert.equal(r.code, 200, JSON.stringify(r.body))
  assert.equal(r.body.into, a)
  assert.equal(r.body.moved.ticket_comments, 1); assert.equal(r.body.moved.time_entries, 1); assert.equal(r.body.moved.ticket_attachments, 1)

  const target = (await api('GET', `tickets/${a}`, 'tok-ict')).body
  assert.ok(target.comments.some(x => x.body === 'Klant gebeld'))
  assert.equal(target.time_entries.length, 1)
  assert.deepEqual(target.checklist.map(i => [i.text, i.position]), [['Toner', 0], ['Papier', 1], ['Kabel', 2]])
  assert.deepEqual(sb.db.ticket_assets.filter(x => x.ticket_id === a).map(x => x.asset_id).sort(), [7, 8])
  assert.equal(sb.db.ticket_assets.filter(x => x.ticket_id === b).length, 0)
  assert.equal(sb.db.visits[0].ticket_id, a)
  assert.equal(sb.db.timers[0].ticket_id, a)
  assert.ok(target.events.some(e => e.type === 'merged_from' && e.new_value === `#${b} Printer doet niks`))

  // Koppeling met c gaat over naar a; koppeling a-b verdwijnt; b is "dubbel van" a
  const links = sb.db.ticket_links
  assert.ok(links.some(l => l.ticket_id === a && l.linked_ticket_id === c && l.kind === 'gerelateerd'))
  assert.ok(!links.some(l => l.ticket_id === b && l.linked_ticket_id === c))
  assert.ok(links.some(l => l.ticket_id === b && l.linked_ticket_id === a && l.kind === 'dubbel'))
  assert.ok(!links.some(l => l.ticket_id === a && l.linked_ticket_id === a))

  const source = (await api('GET', `tickets/${b}`, 'tok-ict')).body
  assert.equal(source.ticket.status, 'Gesloten')
  assert.ok(source.comments.some(x => x.body.startsWith(`Samengevoegd in #${a} Printer kapot`)))
  assert.equal((await api('GET', 'tickets', 'tok-ict')).body.find(t => t.id === b).duplicate_of, a)

  // Niet twee keer
  const again = await api('POST', `tickets/${b}/merge`, 'tok-ict', { into: c })
  assert.equal(again.code, 409); assert.match(again.body.error, new RegExp(`al samengevoegd in #${a}`))
})
