import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { parseSignature, workOrderNumber } = await import(process.cwd() + '/api/_lib/workOrders.js')
const api = (method, path, token = 'tok-ict', body) => call(router, method, { token, query: { __path: path }, body })

// 1x1 transparante PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
sb.db.clients = [{ id: 1, name: 'Bakkerij De Korrel', address: 'Dorpsstraat 1', active: true }]

test('handtekening en nummer', () => {
  assert.equal(parseSignature(PNG).value, PNG)
  assert.match(parseSignature('').error, /ontbreekt/)
  assert.match(parseSignature('data:image/jpeg;base64,AAAA').error, /Ongeldige/)
  assert.match(parseSignature('data:image/png;base64,' + Buffer.from('GIF89a........').toString('base64')).error, /Ongeldige/)
  assert.match(parseSignature('data:image/png;base64,' + 'A'.repeat(400000)).error, /groot/)
  assert.equal(workOrderNumber({ id: 7, work_date: '2026-12-24' }), 'WB-2026-0007')
})

test('werkbon maken, uren boeken, PDF-gegevens en verwijderen', async () => {
  const tid = (await api('POST', 'tickets', 'tok-ict', { title: 'Kassa', client_id: 1 })).body.id
  const body = { work_date: '2026-12-24', performed: 'Kassa-pc vervangen en bonprinter ingesteld.', minutes: 90, signer_name: 'Jan Korrel',
    materials: [{ description: 'Bonprinterkabel', quantity: '2' }, { description: '' }], signature: PNG }

  let r = await api('POST', `tickets/${tid}/work-orders`, 'tok-ict', { ...body, performed: ' ' })
  assert.equal(r.code, 400)
  r = await api('POST', `tickets/${tid}/work-orders`, 'tok-ict', { ...body, signature: undefined })
  assert.equal(r.code, 400)
  r = await api('POST', `tickets/${tid}/work-orders`, 'tok-ict', { ...body, materials: [{ description: 'x', quantity: -1 }] })
  assert.equal(r.code, 400)

  r = await api('POST', `tickets/${tid}/work-orders`, 'tok-ict', body)
  assert.equal(r.code, 201, JSON.stringify(r.body))
  assert.equal(r.body.signature, undefined)
  assert.match(r.body.number, /^WB-2026-\d{4}$/)
  const woId = r.body.id
  const entry = sb.db.time_entries.find(e => e.ticket_id === tid)
  assert.equal(entry.minutes, 90)
  assert.equal(entry.billable, true)
  assert.equal(sb.db.work_orders[0].time_entry_id, entry.id)
  assert.deepEqual(sb.db.work_orders[0].materials, [{ description: 'Bonprinterkabel', quantity: 2 }])
  assert.equal(sb.db.work_orders[0].client_id, 1)
  assert.ok(sb.db.ticket_events.some(e => e.type === 'work_order' && e.new_value === r.body.number))

  // Zonder uren boeken
  r = await api('POST', `tickets/${tid}/work-orders`, 'tok-ict', { ...body, book_time: false })
  assert.equal(r.code, 201)
  assert.equal(sb.db.time_entries.filter(e => e.ticket_id === tid).length, 1)

  r = await api('GET', `tickets/${tid}/work-orders`)
  assert.equal(r.body.length, 2)
  assert.ok(r.body.every(w => w.has_signature && !w.signature))

  r = await api('GET', `work-orders/${woId}`)
  assert.equal(r.code, 200)
  assert.equal(r.body.signature, PNG)
  assert.equal(r.body.client.name, 'Bakkerij De Korrel')
  assert.equal(r.body.ticket.title, 'Kassa')
  assert.equal(r.body.engineer, 'Piet')

  r = await api('DELETE', `work-orders/${woId}`, 'tok-ict')
  assert.equal(r.code, 403)
  r = await api('DELETE', `work-orders/${woId}`, 'tok-admin')
  assert.equal(r.code, 200)
  r = await api('GET', `work-orders/${woId}`)
  assert.equal(r.code, 404)
  assert.ok(ICT)
})
