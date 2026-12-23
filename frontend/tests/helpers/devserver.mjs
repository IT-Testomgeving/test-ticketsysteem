// Lokale testserver: draait de echte Vercel-functies uit frontend/api met een nagebootste
// Supabase, serveert frontend/dist en doet Supabase Auth na. Start met:
//   node --experimental-test-module-mocks tests/helpers/devserver.mjs <poort>   (vanuit frontend/)
import { mock } from 'node:test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createMockSupabase, ADMIN, ICT, MEDEWERKER } from './mocksb.mjs'
import { WebSocketServer } from 'ws'

const ROOT = process.cwd()
const PORT = Number(process.argv[2] || 5199)
const ORIGIN = `http://127.0.0.1:${PORT}`
const sb = createMockSupabase()
globalThis.__sb = sb
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })

// Nagebootste SSL-controle (geen echte verbindingen in tests):
// onbekend.nl = bestaat niet, verlopen.nl = verlopen certificaat, de rest = nog 45 dagen geldig.
import { EventEmitter } from 'node:events'
function fakeTlsConnect(opts, onSecure) {
  const s = new EventEmitter()
  const host = opts.servername
  const expired = host === 'verlopen.nl'
  const validTo = new Date(Date.now() + (expired ? -5 : 45) * 86400000).toUTCString()
  Object.assign(s, {
    end() {}, destroy() {},
    getPeerCertificate: () => ({ valid_to: validTo, issuer: { O: 'Test CA' } }),
    authorized: !expired, authorizationError: expired ? 'CERT_HAS_EXPIRED' : null
  })
  setImmediate(() => host === 'onbekend.nl'
    ? s.emit('error', Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }))
    : onSecure())
  return s
}
mock.module('node:tls', { defaultExport: { connect: fakeTlsConnect }, namedExports: { connect: fakeTlsConnect } })

// Nagebootste Teams-webhook: berichten komen in /__log onder "teams".
process.env.TEAMS_WEBHOOK_URL = 'https://teams.test/webhook'
sb.log.teams = []
const realFetch = globalThis.fetch
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith('https://teams.test/')) {
    sb.log.teams.push(JSON.parse(opts.body))
    return new Response('', { status: 202 })
  }
  return realFetch(url, opts)
}
process.env.SUPABASE_URL = ORIGIN
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
process.env.SUPABASE_ANON_KEY = 'anon'
process.env.SITE_URL = ORIGIN

const PASSWORD = 'Welkom12345!'
function jwt(uid) {
  const b = d => Buffer.from(JSON.stringify(d)).toString('base64url')
  return `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub: uid, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated', aud: 'authenticated' })}.sig`
}
for (const id of [ADMIN, ICT, MEDEWERKER]) sb.tokens[jwt(id)] = id
function session(profile, fresh = false) {
  // fresh: een nieuw token (zoals bij het verversen van een sessie)
  const token = (!fresh && Object.keys(sb.tokens).find(t => sb.tokens[t] === profile.id && t.includes('.')))
    || (() => { const t = `${jwt(profile.id)}${fresh ? Math.random().toString(36).slice(2) : ''}`; sb.tokens[t] = profile.id; return t })()
  return {
    access_token: token, token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `r-${profile.id}`,
    user: { id: profile.id, email: profile.email, aud: 'authenticated', role: 'authenticated' }
  }
}

// Bestandsroutering zoals Vercel: [param]-mappen en -bestanden.
function resolve(segments, dir = path.join(ROOT, 'api'), params = {}) {
  if (!segments.length) {
    const idx = path.join(dir, 'index.js')
    return fs.existsSync(idx) ? { file: idx, params } : null
  }
  const [head, ...rest] = segments
  const entries = fs.readdirSync(dir)
  if (!rest.length && entries.includes(head + '.js')) return { file: path.join(dir, head + '.js'), params }
  if (entries.includes(head) && fs.statSync(path.join(dir, head)).isDirectory()) {
    const found = resolve(rest, path.join(dir, head), params)
    if (found) return found
  }
  for (const e of entries) {
    const m = e.match(/^\[(\w+)\](\.js)?$/)
    if (!m) continue
    const p = { ...params, [m[1]]: decodeURIComponent(head) }
    if (m[2] && !rest.length) return { file: path.join(dir, e), params: p }
    if (!m[2]) { const found = resolve(rest, path.join(dir, e), p); if (found) return found }
  }
  return null
}

const types = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.html': 'text/html' }

const sockets = new Map()
const wss = new WebSocketServer({ noServer: true })
wss.on('connection', ws => {
  sockets.set(ws, new Set())
  ws.on('close', () => sockets.delete(ws))
  ws.on('message', data => {
    const [joinRef, ref, topic, event, payload] = JSON.parse(String(data))
    const reply = (status, response = {}) => ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status, response }]))
    if (event === 'heartbeat') return reply('ok')
    if (event === 'phx_join') {
      const uid = sb.tokens[payload.access_token]
      const member = sb.db.profiles.find(p => p.id === uid && p.active)
      // Nabootsing van de RLS-policy: alleen actieve collega's op een privé-kanaal.
      if (!payload.config?.private || !member) return reply('error', { reason: 'Unauthorized' })
      sockets.get(ws).add(topic)
      sb.log.joins = (sb.log.joins || 0) + 1
      return reply('ok', { postgres_changes: [] })
    }
    if (event === 'phx_leave') { sockets.get(ws).delete(topic); return reply('ok') }
  })
})

const server = http.createServer(async (req, nodeRes) => {
  const url = new URL(req.url, ORIGIN)
  let raw = ''
  for await (const chunk of req) raw += chunk
  const send = (code, body, type = 'application/json') => {
    nodeRes.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' })
    nodeRes.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body))
  }
  if (req.method === 'OPTIONS') return send(204, '')

  // Supabase Auth nabootsen
  if (url.pathname.startsWith('/auth/v1/')) {
    const bearer = (req.headers.authorization || '').replace(/^Bearer /, '')
    const who = sb.db.profiles.find(p => p.id === sb.tokens[bearer])
    if (url.pathname === '/auth/v1/token') {
      const b = JSON.parse(raw || '{}')
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        sb.log.refreshes = (sb.log.refreshes || 0) + 1
        const p = sb.db.profiles.find(x => `r-${x.id}` === b.refresh_token)
        return p ? send(200, session(p, true)) : send(400, { error: 'invalid_grant', msg: 'Invalid Refresh Token' })
      }
      const p = sb.db.profiles.find(x => x.email === b.email)
      if (!p || b.password !== PASSWORD) return send(400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' })
      return send(200, session(p))
    }
    if (url.pathname === '/auth/v1/user') return who ? send(200, session(who).user) : send(401, { msg: 'no' })
    if (url.pathname === '/auth/v1/logout') return send(204, '')
    if (url.pathname === '/auth/v1/recover') return send(200, {})
    return send(404, {})
  }
  if (url.pathname === '/realtime/v1/api/broadcast') {
    if (req.headers.apikey !== 'service') return send(401, {})
    for (const m of JSON.parse(raw).messages) {
      sb.log.broadcasts.push(m)
      const topic = `realtime:${m.topic}`
      for (const [ws, topics] of sockets) {
        if (topics.has(topic)) ws.send(JSON.stringify([null, null, topic, 'broadcast', { type: 'broadcast', event: m.event, payload: m.payload }]))
      }
    }
    return send(202, '')
  }
  if (url.pathname.startsWith('/realtime/')) return send(404, '')
  // Supabase Storage nabootsen (upload via ondertekende link, download)
  const up = url.pathname.match(/^\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/)
  if (up) {
    const path = decodeURIComponent(up[2])
    if (url.searchParams.get('token') !== 'up-' + path) return send(400, { message: 'bad token' })
    const type = (raw.match(/Content-Type: ([^\r\n]+)\r\n\r\n/g) || []).pop()?.replace(/Content-Type: |\r\n/g, '') || req.headers['content-type']
    sb.objects[path] = { size: Number(req.headers['content-length'] || raw.length), mimetype: type }
    return send(200, { Key: `${up[1]}/${path}` })
  }
  if (url.pathname.startsWith('/dl/')) return send(200, 'bestand', 'application/octet-stream')

  // Testhulp: data inzien/aanpassen
  if (url.pathname === '/__revoke') {
    // Alle tokens van een gebruiker ongeldig maken (verlopen sessie nabootsen).
    for (const t of Object.keys(sb.tokens)) if (sb.tokens[t] === url.searchParams.get('user')) delete sb.tokens[t]
    return send(200, {})
  }
  if (url.pathname === '/__db') return send(200, sb.db)
  if (url.pathname === '/__log') return send(200, { ...sb.log, objects: sb.objects })
  if (url.pathname === '/__patch') {
    const { table, id, changes, insert } = JSON.parse(raw)
    if (insert) { sb.db[table].push(...insert); return send(200, {}) }
    Object.assign(sb.db[table].find(r => r.id === id), changes)
    return send(200, {})
  }

  if (url.pathname.startsWith('/api/')) {
    // Zelfde als de rewrite in vercel.json: alles naar api/router.js met __path.
    const found = { file: path.join(ROOT, 'api', 'router.js'), params: { __path: url.pathname.slice(5) } }
    const handler = (await import(found.file + '?v=' + fs.statSync(found.file).mtimeMs)).default
    let body
    try { body = raw ? JSON.parse(raw) : undefined } catch { body = raw }
    const vreq = { method: req.method, headers: req.headers, query: { ...Object.fromEntries(url.searchParams), ...found.params }, body, url: req.url }
    let code = 200; const hdrs = {}
    const vres = {
      status(c) { code = c; return vres },
      setHeader(k, v) { hdrs[k] = v; return vres },
      json(b) { nodeRes.writeHead(code, { 'Content-Type': 'application/json', ...hdrs }); nodeRes.end(JSON.stringify(b)); return vres },
      send(b) { nodeRes.writeHead(code, hdrs); nodeRes.end(b); return vres },
      end(b) { nodeRes.writeHead(code, hdrs); nodeRes.end(b); return vres }
    }
    try { await handler(vreq, vres) } catch (e) { console.error(e); send(500, { error: String(e) }) }
    return
  }

  const file = path.join(ROOT, 'dist', url.pathname)
  if (url.pathname !== '/' && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return send(200, fs.readFileSync(file), types[path.extname(file)] || 'application/octet-stream')
  }
  return send(200, fs.readFileSync(path.join(ROOT, 'dist', 'index.html')), 'text/html')
})
server.on('upgrade', (req, socket, head) => {
  if (!req.url.startsWith('/realtime/v1/websocket')) return socket.destroy()
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req))
})
server.listen(PORT, '127.0.0.1', () => console.log('devserver op', ORIGIN))
