import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT, MEDEWERKER } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'
const r = p => import(process.cwd() + p).then(m => m.default)
const tickets = await r('/api/_routes/tickets/index.js')
const one = await r('/api/_routes/tickets/[id]/index.js')
const start = await r('/api/_routes/tickets/[id]/attachments/index.js')
const confirm = await r('/api/_routes/tickets/[id]/attachments/confirm.js')
const att = await r('/api/_routes/attachments/[id].js')

test('bijlagen', async () => {
  await call(tickets, 'POST', { token: 'tok-ict', body: { title: 'Scherm kapot' } })
  // Validatie
  assert.equal((await call(start, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { file_name: 'virus.exe', size: 10 } })).code, 400)
  assert.equal((await call(start, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { file_name: 'groot.pdf', size: 11 * 1024 * 1024 } })).code, 400)
  assert.equal((await call(start, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { file_name: 'leeg.pdf', size: 0 } })).code, 400)
  assert.equal((await call(start, 'POST', { token: 'tok-ict', query: { id: '9' }, body: { file_name: 'a.pdf', size: 5 } })).code, 404)
  assert.equal((await call(start, 'POST', { query: { id: '1' }, body: { file_name: 'a.pdf', size: 5 } })).code, 401)

  const s = await call(start, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { file_name: 'Foto van scherm (1).PNG', size: 2048 } })
  assert.equal(s.code, 200)
  assert.match(s.body.path, /^1\/[0-9a-f-]{36}-Foto-van-scherm-1\.png$/)
  // Bevestigen zonder upload -> fout
  assert.equal((await call(confirm, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { path: s.body.path, file_name: s.body.file_name } })).code, 400)
  // Pad van ander ticket / rare paden
  assert.equal((await call(confirm, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { path: '2/' + s.body.path.slice(2), file_name: 'a.png' } })).code, 400)
  assert.equal((await call(confirm, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { path: '1/../../etc/passwd', file_name: 'a.png' } })).code, 400)

  sb.objects[s.body.path] = { size: 2048, mimetype: 'image/png' }
  const c = await call(confirm, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { path: s.body.path, file_name: s.body.file_name } })
  assert.equal(c.code, 201)
  assert.equal(c.body.file_name, 'Foto van scherm (1).PNG'); assert.equal(c.body.size_bytes, 2048); assert.equal(c.body.uploaded_by, ICT)
  assert.equal((await call(confirm, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { path: s.body.path, file_name: s.body.file_name } })).code, 409)
  assert.ok(sb.db.ticket_events.some(e => e.type === 'attachment_added' && e.new_value === 'Foto van scherm (1).PNG'))

  // Te groot na upload -> geweigerd en opgeruimd
  const s2 = await call(start, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { file_name: 'log.txt', size: 100 } })
  sb.objects[s2.body.path] = { size: 20 * 1024 * 1024, mimetype: 'text/plain' }
  assert.equal((await call(confirm, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { path: s2.body.path, file_name: 'log.txt' } })).code, 400)
  assert.equal(sb.objects[s2.body.path], undefined)

  // Detail bevat bijlagen
  const d = await call(one, 'GET', { token: 'tok-ict', query: { id: '1' } })
  assert.equal(d.body.attachments.length, 1)
  assert.equal(d.body.attachments[0].storage_path, undefined, 'opslagpad niet naar buiten')

  // Download
  const dl = await call(att, 'GET', { token: 'tok-ict', query: { id: '1' } })
  assert.equal(dl.code, 200); assert.match(dl.body.url, /download=Foto/)
  assert.equal((await call(att, 'GET', { token: 'tok-ict', query: { id: '99' } })).code, 404)

  // Medewerker mag andermans bijlage niet verwijderen
  assert.equal((await call(att, 'DELETE', { token: 'tok-mw', query: { id: '1' } })).code, 403)
  assert.equal((await call(att, 'DELETE', { token: 'tok-admin', query: { id: '1' } })).code, 200)
  assert.equal(sb.db.ticket_attachments.length, 0)
  assert.equal(sb.objects[s.body.path], undefined)
  assert.ok(sb.db.ticket_events.some(e => e.type === 'attachment_removed'))

  // Ticket verwijderen ruimt bestanden op
  const s3 = await call(start, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { file_name: 'x.pdf', size: 5 } })
  sb.objects[s3.body.path] = { size: 5, mimetype: 'application/pdf' }
  await call(confirm, 'POST', { token: 'tok-ict', query: { id: '1' }, body: { path: s3.body.path, file_name: 'x.pdf' } })
  sb.db.ticket_attachments = sb.db.ticket_attachments // cascade nabootsen hieronder
  assert.equal((await call(one, 'DELETE', { token: 'tok-ict', query: { id: '1' } })).code, 200)
  assert.equal(sb.objects[s3.body.path], undefined)
  void MEDEWERKER
})
