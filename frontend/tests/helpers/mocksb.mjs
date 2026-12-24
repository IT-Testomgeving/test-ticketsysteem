// Nabootsing van de Supabase-client voor tests (geen echte database nodig).
export const ADMIN = '11111111-1111-1111-1111-111111111111'
export const ICT = '22222222-2222-2222-2222-222222222222'
export const MEDEWERKER = '44444444-4444-4444-4444-444444444444'

export function createMockSupabase() {
  const db = {
    tickets: [],
    profiles: [
      { id: ADMIN, email: 'thijn@ictmyday.nl', full_name: 'Thijn', role: 'beheerder', active: true, created_at: '2026-12-01T00:00:00Z' },
      { id: ICT, email: 'piet@ictmyday.nl', full_name: 'Piet', role: 'ict', active: true, created_at: '2026-12-01T00:00:00Z' },
      { id: MEDEWERKER, email: 'marie@ictmyday.nl', full_name: 'Marie', role: 'medewerker', active: true, created_at: '2026-12-01T00:00:00Z' }
    ],
    ticket_comments: [], ticket_events: [], ticket_attachments: [], notifications: [],
    categories: ['Hardware', 'Software', 'Netwerk', 'Account & toegang', 'Printer', 'Overig']
      .map((name, i) => ({ id: i + 1, name, active: true, sort_order: (i + 1) * 10, created_at: '2026-12-01T00:00:00Z' }))
  }
  const ids = { categories: 6 }
  const tokens = { 'tok-admin': ADMIN, 'tok-ict': ICT, 'tok-mw': MEDEWERKER }
  const log = { invites: [], bans: {}, storage: [], broadcasts: [], mails: [] }
  const objects = {}
  const missingTables = new Set()
  let clock = Date.parse('2026-12-21T09:00:00Z')
  const now = () => new Date(clock += 1000).toISOString()

  function builder(table) {
    db[table] ??= []
    const st = { op: 'select', f: [], vals: null, one: null, order: [], limit: null, count: false }
    const rows = () => db[table]
    const b = {
      select(cols, opts) { if (st.op === 'select' && cols && cols !== '*') st.cols = cols.split(',').map(c => c.trim()); if (opts?.count) st.count = true; if (opts?.head) st.head = true; return b },
      insert(v) { st.op = 'insert'; st.vals = v; return b },
      upsert(v, o) { st.op = 'upsert'; st.vals = v; st.conflict = o?.onConflict; return b },
      update(v) { st.op = 'update'; st.vals = v; return b },
      delete() { st.op = 'delete'; return b },
      eq(c, v) { st.f.push(r => r[c] === v); return b },
      neq(c, v) { st.f.push(r => r[c] !== v); return b },
      in(c, vs) { st.f.push(r => vs.includes(r[c])); return b },
      is(c, v) { st.f.push(r => (r[c] ?? null) === v); return b },
      not(c, op, v) { st.f.push(r => !(op === 'is' ? (r[c] ?? null) === v : r[c] === v)); return b },
      gte(c, v) { st.f.push(r => r[c] >= v); return b },
      lte(c, v) { st.f.push(r => r[c] <= v); return b },
      gt(c, v) { st.f.push(r => r[c] > v); return b },
      lt(c, v) { st.f.push(r => r[c] < v); return b },
      order(c, o = {}) { st.order.push([c, o.ascending !== false]); return b },
      limit(n) { st.limit = n; return b },
      range(from, to) { st.range = [from, to]; return b },
      single() { st.one = 'single'; return b },
      maybeSingle() { st.one = 'maybe'; return b },
      then(res, rej) {
        if (missingTables.has(table)) return Promise.resolve({ data: null, error: { message: `relation "public.${table}" does not exist` } }).then(res, rej)
        const m = r => st.f.every(f => f(r))
        let data
        if (st.op === 'select') {
          data = rows().filter(m).map(r => ({ ...r }))
          for (const [c, asc] of [...st.order].reverse()) {
            data.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1))
          }
          if (st.limit) data = data.slice(0, st.limit)
          if (st.range) data = data.slice(st.range[0], st.range[1] + 1)
          if (st.cols) data = data.map(r => Object.fromEntries(st.cols.map(c => [c, r[c]])))
        }
        if (st.op === 'insert' || st.op === 'upsert') {
          const list = Array.isArray(st.vals) ? st.vals : [st.vals]
          data = list.map(v => {
            if (st.op === 'upsert' && v.id !== undefined) {
              const existing = rows().find(r => r.id === v.id)
              if (existing) return Object.assign(existing, v)
            }
            if (st.op === 'upsert' && st.conflict) {
              const keys = st.conflict.split(',').map(k => k.trim())
              const existing = rows().find(r => keys.every(k => r[k] === v[k]))
              if (existing) return Object.assign(existing, v)
            }
            const defaults = { created_at: now() }
            if (table === 'tickets') Object.assign(defaults, { status: 'Open', assigned_to: null, category: null, labels: [] })
            if (table === 'profiles' || table === 'categories') Object.assign(defaults, { active: true })
            if (table === 'ticket_comments') Object.assign(defaults, { internal: false, kind: 'notitie' })
            if (table === 'clients') Object.assign(defaults, { active: true, client_number: null, email: null, phone: null, address: null, notes: null })
            if (table === 'tickets') Object.assign(defaults, { client_id: null, contact_id: null, sla_paused_at: null, sla_paused_minutes: 0, contract_id: null, response_due_at: null, first_response_at: null })
            if (table === 'client_domains') Object.assign(defaults, { ssl_check: true, ssl_expires_at: null, ssl_issuer: null, ssl_error: null, ssl_checked_at: null, expires_on: null })
            if (table === 'project_phases') Object.assign(defaults, { done: false, due_date: null })
            if (table === 'projects') Object.assign(defaults, { owner_id: null, client_id: null, start_date: null, due_date: null, budget_hours: null, description: null })
            if (table === 'client_licenses') Object.assign(defaults, { auto_renew: false, expires_on: null, quantity: null })
            if (table === 'ticket_checklist_items') Object.assign(defaults, { done: false, done_by: null, done_at: null, position: 0 })
            if (table === 'days_off') Object.assign(defaults, { label: 'Vrije dag' })
            if (table === 'time_entries') Object.assign(defaults, { billable: true, description: null })
            if (table === 'recurring_tasks') Object.assign(defaults, { active: true, last_run: null, description: '', priority: 'Normaal', client_id: null, assigned_to: null, category: null })
            if (table === 'assets') Object.assign(defaults, { status: 'In gebruik', client_id: null, contact_id: null, serial_number: null, asset_tag: null, warranty_until: null, purchase_date: null })
            const r = { ...defaults, ...v }
            if (r.id === undefined) r.id = (ids[table] = (ids[table] || 0) + 1)
            rows().push(r)
            return { ...r }
          })
        }
        if (st.op === 'update') { data = rows().filter(m); data.forEach(r => Object.assign(r, st.vals)); data = data.map(r => ({ ...r })) }
        if (st.op === 'delete') { data = rows().filter(m); db[table] = rows().filter(r => !m(r)) }
        const count = data.length
        if (st.head) data = null
        if (st.one) {
          if (st.one === 'single' && data.length !== 1) return Promise.resolve({ data: null, error: { message: 'not single' } }).then(res, rej)
          data = data[0] ?? null
        }
        return Promise.resolve({ data, error: null, count: st.count ? count : null }).then(res, rej)
      }
    }
    return b
  }

  const client = {
    from: builder,
    rpc: async () => ({ data: null, error: null }),
    channel: name => ({
      send: async msg => { log.broadcasts.push([name, msg]); return 'ok' },
      subscribe: cb => { cb?.('SUBSCRIBED'); return {} },
      httpSend: async msg => { log.broadcasts.push([name, msg]); return { success: true } }
    }),
    removeChannel: async () => {},
    storage: {
      from: bucket => ({
        createSignedUploadUrl: async path => { log.storage.push(['upload', bucket, path]); return { data: { signedUrl: `https://sb.test/upload/${path}`, token: 'up-' + path, path }, error: null } },
        createSignedUrl: async (path, exp, opts) => { log.storage.push(['download', bucket, path, opts]); return { data: { signedUrl: `${process.env.SUPABASE_URL}/dl/${path}?download=${encodeURIComponent(opts?.download || '')}` }, error: null } },
        remove: async paths => { log.storage.push(['remove', bucket, paths]); for (const p of paths) delete objects[p]; return { data: [], error: null } },
        list: async (folder, opts = {}) => ({
          data: Object.entries(objects)
            .filter(([p]) => p.startsWith(folder + '/') && !p.slice(folder.length + 1).includes('/'))
            .map(([p, meta]) => ({ name: p.slice(folder.length + 1), metadata: meta }))
            .filter(o => !opts.search || o.name.includes(opts.search)),
          error: null
        })
      })
    },
    auth: {
      getUser: async t => tokens[t] ? { data: { user: { id: tokens[t] } }, error: null } : { data: { user: null }, error: { message: 'bad' } },
      admin: {
        inviteUserByEmail: async (email, opts) => {
          log.invites.push([email, opts.redirectTo])
          const id = tokens['tok-' + email] || `00000000-0000-0000-0000-${String(100 + log.invites.length).padStart(12, '0')}`
          tokens['tok-' + email] = id
          return { data: { user: { id } }, error: null }
        },
        listUsers: async () => ({ data: { users: [{ id: ADMIN, last_sign_in_at: '2026-12-21T10:00:00Z' }] }, error: null }),
        updateUserById: async (id, o) => { log.bans[id] = o.ban_duration; return { error: null } }
      }
    }
  }
  return { client, db, tokens, log, objects, missingTables }
}

export async function call(handler, method, { token, query = {}, body, headers: extra = {} } = {}) {
  const out = { code: 0, body: null, headers: {}, raw: null }
  const res = {
    status(c) { out.code = c; return res },
    json(b) { out.body = b; return res },
    send(b) { out.raw = b; return res },
    setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res },
    end(b) { if (b !== undefined) out.raw = b; return res }
  }
  const headers = { host: 'test-ticketsysteem-frontend.vercel.app', ...extra }
  if (token) headers.authorization = 'Bearer ' + token
  await handler({ method, query, body, headers }, res)
  return out
}
