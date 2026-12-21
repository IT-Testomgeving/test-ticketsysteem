import { test, mock } from 'node:test'
import assert from 'node:assert/strict'

const ADMIN = '11111111-1111-1111-1111-111111111111'
const ICT = '22222222-2222-2222-2222-222222222222'
const NOPROFILE = '33333333-3333-3333-3333-333333333333'
const tokens = { 'tok-admin': ADMIN, 'tok-ict': ICT, 'tok-np': NOPROFILE }
const db = {
  tickets: [], profiles: [
    { id: ADMIN, email: 'thijn@ictmyday.nl', full_name: 'Thijn', role: 'beheerder', active: true, created_at: 'x' },
    { id: ICT, email: 'ict@ictmyday.nl', full_name: 'Ict', role: 'ict', active: true, created_at: 'x' }]
}
let nextTicket = 1, nextUser = 100
const bans = {}, invites = []

function builder(table) {
  const st = { op: 'select', f: [], vals: null, one: null }
  const rows = () => (db[table] ??= [])
  const b = {
    select() { return b }, order() { return b },
    insert(v) { st.op = 'insert'; st.vals = v; return b },
    update(v) { st.op = 'update'; st.vals = v; return b },
    delete() { st.op = 'delete'; return b },
    eq(c, v) { st.f.push([c, v]); return b },
    in(c, vs) { st.f.push([c, { in: vs }]); return b },
    single() { st.one = 'single'; return b }, maybeSingle() { st.one = 'maybe'; return b },
    then(res, rej) {
      const m = r => st.f.every(([c, v]) => (v && v.in ? v.in.includes(r[c]) : r[c] === v))
      let data
      if (st.op === 'select') data = rows().filter(m).sort((a, b) => (b.id > a.id ? 1 : -1))
      if (st.op === 'insert') {
        const r = table === 'tickets' ? { id: nextTicket++, status: 'Open', created_at: 'nu', assigned_to: null, ...st.vals } : { active: true, ...st.vals }
        rows().push(r); data = [r]
      }
      if (st.op === 'update') { data = rows().filter(m); data.forEach(r => Object.assign(r, st.vals)) }
      if (st.op === 'delete') { data = rows().filter(m); db[table] = rows().filter(r => !m(r)) }
      if (st.one) data = data[0] ?? null
      return Promise.resolve({ data, error: null }).then(res, rej)
    }
  }
  return b
}
const client = {
  from: builder,
  auth: {
    getUser: async t => tokens[t] ? { data: { user: { id: tokens[t] } }, error: null } : { data: { user: null }, error: { message: 'bad' } },
    admin: {
      inviteUserByEmail: async (email, opts) => {
        invites.push([email, opts.redirectTo])
        const id = tokens['tok-' + email] || `00000000-0000-0000-0000-000000000${nextUser++}`
        tokens['tok-' + email] = id
        return { data: { user: { id } }, error: null }
      },
      listUsers: async () => ({ data: { users: [{ id: ADMIN, last_sign_in_at: '2026-12-21T10:00:00Z' }] }, error: null }),
      updateUserById: async (id, o) => { bans[id] = o.ban_duration; return { error: null } }
    }
  }
}
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.SUPABASE_ANON_KEY = 'anon'

const r = p => import(process.cwd() + p).then(m => m.default)
const [tickets, ticket, status, assign, users, userOne, userInvite, me, config] = await Promise.all([
  r('/api/_routes/tickets/index.js'), r('/api/_routes/tickets/[id]/index.js'), r('/api/_routes/tickets/[id]/status.js'), r('/api/_routes/tickets/[id]/assign.js'),
  r('/api/_routes/users/index.js'), r('/api/_routes/users/[id]/index.js'), r('/api/_routes/users/[id]/invite.js'), r('/api/_routes/me.js'), r('/api/_routes/config.js')])

async function call(h, method, { token, query = {}, body } = {}) {
  const out = { code: 0, body: null }
  const res = { status(c) { out.code = c; return res }, json(b) { out.body = b; return res }, setHeader() {} }
  const headers = { host: 'test-ticketsysteem-frontend.vercel.app' }
  if (token) headers.authorization = 'Bearer ' + token
  await h({ method, query, body, headers }, res); return out
}
const eq = (label, actual, expected) => assert.deepEqual(actual, expected, label)

test('accounts en rechten', async () => {
  eq('config', (await call(config, 'GET')).body, { auth: true, supabaseUrl: 'http://x', supabaseAnonKey: 'anon' })
  eq('geen token', (await call(tickets, 'GET')).code, 401)
  eq('fout token', (await call(tickets, 'GET', { token: 'fout' })).code, 401)
  eq('geen profiel', (await call(tickets, 'GET', { token: 'tok-np' })).code, 403)
  eq('me', (await call(me, 'GET', { token: 'tok-ict' })).body.role, 'ict')

  eq('ict maakt ticket', (await call(tickets, 'POST', { token: 'tok-ict', body: { title: 'Printer', priority: 'Hoog' } })).code, 201)
  eq('created_by', db.tickets[0].created_by, ICT); eq('updated_by', db.tickets[0].updated_by, ICT)

  eq('status admin', (await call(status, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { status: 'In behandeling' } })).code, 200)
  eq('updated_by admin', db.tickets[0].updated_by, ADMIN)

  eq('toewijzen', (await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: ICT } })).code, 200)
  eq('assigned', db.tickets[0].assigned_to, ICT)
  eq('toewijzen zonder profiel', (await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: NOPROFILE } })).code, 400)
  eq('toewijzen ongeldig', (await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: 'x' } })).code, 400)
  eq('ontkoppelen', (await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: null } })).code, 200)
  eq('null', db.tickets[0].assigned_to, null)

  eq('ict bewerkt', (await call(ticket, 'PATCH', { token: 'tok-ict', query: { id: '1' }, body: { title: 'Nieuw', description: '', priority: 'Laag' } })).code, 200)
  await call(tickets, 'POST', { token: 'tok-ict', body: { title: 'Weg' } })
  eq('ict verwijdert', (await call(ticket, 'DELETE', { token: 'tok-ict', query: { id: '2' } })).code, 200)

  const l = await call(users, 'GET', { token: 'tok-ict' })
  eq('ict lijst', [l.code, l.body.length, 'last_sign_in_at' in l.body[0]], [200, 2, false])
  eq('ict nodigt uit', (await call(users, 'POST', { token: 'tok-ict', body: { email: 'a@b.nl', full_name: 'A', role: 'ict' } })).code, 403)
  eq('ict wijzigt rol', (await call(userOne, 'PATCH', { token: 'tok-ict', query: { id: ADMIN }, body: { role: 'ict' } })).code, 403)
  eq('ict herinvite', (await call(userInvite, 'POST', { token: 'tok-ict', query: { id: ICT } })).code, 403)

  eq('ongeldig adres', (await call(users, 'POST', { token: 'tok-admin', body: { email: 'geen-mail', full_name: 'A', role: 'ict' } })).code, 400)
  eq('ongeldige rol', (await call(users, 'POST', { token: 'tok-admin', body: { email: 'a@b.nl', full_name: 'A', role: 'baas' } })).code, 400)
  const inv = await call(users, 'POST', { token: 'tok-admin', body: { email: ' Nieuw@ICTmyday.nl ', full_name: 'Nieuw', role: 'ict' } })
  eq('uitnodigen', inv.code, 201)
  eq('invite', invites[0], ['nieuw@ictmyday.nl', 'https://test-ticketsysteem-frontend.vercel.app'])
  eq('dubbel', (await call(users, 'POST', { token: 'tok-admin', body: { email: 'nieuw@ictmyday.nl', full_name: 'X', role: 'ict' } })).code, 409)
  eq('admin ziet inloginfo', 'last_sign_in_at' in (await call(users, 'GET', { token: 'tok-admin' })).body[0], true)
  eq('herinvite', (await call(userInvite, 'POST', { token: 'tok-admin', query: { id: inv.body.id } })).code, 200)
  eq('nieuwe collega', (await call(tickets, 'GET', { token: 'tok-nieuw@ictmyday.nl' })).code, 200)

  eq('blokkeren', (await call(userOne, 'PATCH', { token: 'tok-admin', query: { id: ICT }, body: { active: false } })).code, 200)
  eq('ban', bans[ICT], '876000h')
  eq('geblokkeerd geen toegang', (await call(tickets, 'GET', { token: 'tok-ict' })).code, 403)
  eq('geblokkeerd toewijzen', (await call(assign, 'PATCH', { token: 'tok-admin', query: { id: '1' }, body: { assigned_to: ICT } })).code, 400)
  eq('deblokkeren+rol', (await call(userOne, 'PATCH', { token: 'tok-admin', query: { id: ICT }, body: { active: true, role: 'beheerder' } })).code, 200)
  eq('unban', bans[ICT], 'none')
  eq('nieuwe rol', (await call(me, 'GET', { token: 'tok-ict' })).body.role, 'beheerder')

  eq('eigen rol', (await call(userOne, 'PATCH', { token: 'tok-admin', query: { id: ADMIN }, body: { role: 'ict' } })).code, 400)
  eq('eigen blokkade', (await call(userOne, 'PATCH', { token: 'tok-admin', query: { id: ADMIN }, body: { active: false } })).code, 400)
  eq('ongeldig id', (await call(userOne, 'PATCH', { token: 'tok-admin', query: { id: 'x' }, body: { role: 'ict' } })).code, 400)
})
