import tls from 'node:tls'
import { getSupabase } from './supabase.js'
import { isDate } from './time.js'
import { dateNL } from './contracts.js'

export const WARN_DAYS = 30
const DAY = 24 * 60 * 60 * 1000

function optText(b, key, max, out) {
  if (!(key in b)) return null
  if (b[key] === null || b[key] === undefined) { out[key] = null; return null }
  if (typeof b[key] !== 'string') return `Ongeldige waarde voor ${key}`
  const v = b[key].trim()
  if (v.length > max) return `${key} is te lang (max. ${max} tekens)`
  out[key] = v || null
  return null
}

function optDate(b, key, label, out) {
  if (!(key in b)) return null
  if (b[key] === null || b[key] === '') { out[key] = null; return null }
  if (!isDate(b[key])) return `Ongeldige ${label}`
  out[key] = b[key]
  return null
}

export function parseLicense(body, { partial = false } = {}) {
  const b = body || {}
  const out = {}
  if (!partial || 'product' in b) {
    const product = typeof b.product === 'string' ? b.product.trim() : ''
    if (!product || product.length > 120) return { error: 'Product is verplicht (max. 120 tekens)' }
    out.product = product
  }
  for (const err of [optText(b, 'supplier', 120, out), optText(b, 'notes', 1000, out), optDate(b, 'expires_on', 'verloopdatum', out)]) {
    if (err) return { error: err }
  }
  if ('quantity' in b) {
    if (b.quantity === null || b.quantity === '') out.quantity = null
    else {
      const q = Number(b.quantity)
      if (!Number.isInteger(q) || q < 1 || q > 100000) return { error: 'Aantal moet een heel getal van 1 t/m 100.000 zijn' }
      out.quantity = q
    }
  }
  if ('auto_renew' in b) {
    if (typeof b.auto_renew !== 'boolean') return { error: 'Ongeldige waarde voor automatisch verlengen' }
    out.auto_renew = b.auto_renew
  }
  return { value: out }
}

const HOST_RE = /^(?=.{3,253}$)(?!-)(?:[a-z0-9-]{1,63}\.)+[a-z]{2,63}$/

// "https://www.Example.nl/pad" -> "www.example.nl"
export function normalizeDomain(value) {
  if (typeof value !== 'string') return null
  let v = value.trim().toLowerCase().replace(/^[a-z]+:\/\//, '')
  v = v.split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '')
  return HOST_RE.test(v) && !v.split('.').some(part => part.startsWith('-') || part.endsWith('-')) ? v : null
}

export function parseDomain(body, { partial = false } = {}) {
  const b = body || {}
  const out = {}
  if (!partial || 'domain' in b) {
    const d = normalizeDomain(b.domain)
    if (!d) return { error: 'Ongeldige domeinnaam (bijv. voorbeeld.nl)' }
    out.domain = d
  }
  for (const err of [optText(b, 'registrar', 120, out), optText(b, 'dns_host', 120, out), optText(b, 'notes', 1000, out), optDate(b, 'expires_on', 'verloopdatum', out)]) {
    if (err) return { error: err }
  }
  if ('ssl_check' in b) {
    if (typeof b.ssl_check !== 'boolean') return { error: 'Ongeldige waarde voor SSL-controle' }
    out.ssl_check = b.ssl_check
  }
  return { value: out }
}

const day = v => (v ? String(v).slice(0, 10) : null)
export const normalizeLicense = l => ({ ...l, expires_on: day(l.expires_on) })
export const normalizeDomainRow = d => ({ ...d, expires_on: day(d.expires_on) })

// Leest het certificaat van een website. Ook verlopen of ongeldige certificaten worden
// gelezen (rejectUnauthorized: false); de fout komt dan in `error`.
export function checkCertificate(host, { port = 443, timeoutMs = 8000 } = {}) {
  return new Promise(resolve => {
    let done = false
    const finish = result => { if (!done) { done = true; resolve(result) } }
    let socket
    try {
      socket = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: timeoutMs }, () => {
        const cert = socket.getPeerCertificate()
        socket.end()
        if (!cert || !cert.valid_to) return finish({ error: 'Geen certificaat ontvangen' })
        const expires = new Date(cert.valid_to)
        const issuer = cert.issuer?.O || cert.issuer?.CN || null
        let error = socket.authorized ? null : String(socket.authorizationError || 'Certificaat niet vertrouwd')
        if (expires.getTime() < Date.now()) error = 'Certificaat is verlopen'
        finish({ expires_at: expires.toISOString(), issuer, error })
      })
      socket.on('timeout', () => { socket.destroy(); finish({ error: 'Geen antwoord (time-out)' }) })
      socket.on('error', err => finish({ error: err.code === 'ENOTFOUND' ? 'Domein niet gevonden' : err.message }))
    } catch (err) {
      finish({ error: err.message })
    }
  })
}

// Controleert één domein en slaat het resultaat op.
export async function checkDomain(domain) {
  const result = await checkCertificate(domain.domain)
  const update = {
    ssl_checked_at: new Date().toISOString(),
    ssl_error: result.error ? String(result.error).slice(0, 300) : null,
    ...(result.expires_at ? { ssl_expires_at: result.expires_at, ssl_issuer: result.issuer } : {})
  }
  const { data, error } = await getSupabase().from('client_domains').update(update).eq('id', domain.id).select('*').single()
  if (error) throw error
  return normalizeDomainRow(data)
}

// Dagelijkse controle van alle domeinen met SSL-controle aan (max. 8 tegelijk).
export async function checkAllDomains() {
  const { data, error } = await getSupabase().from('client_domains').select('*').eq('ssl_check', true)
  if (error) return { status: 'overgeslagen', detail: 'Domeinen nog niet beschikbaar (SQL 18 uitvoeren)' }
  const list = data || []
  let failed = 0
  for (let i = 0; i < list.length; i += 8) {
    const results = await Promise.all(list.slice(i, i + 8).map(d => checkDomain(d).catch(err => ({ ssl_error: err.message }))))
    failed += results.filter(r => r.ssl_error).length
  }
  if (!list.length) return { status: 'ok', detail: 'Geen domeinen om te controleren' }
  return { status: 'ok', detail: `${list.length} gecontroleerd${failed ? `, ${failed} met een probleem` : ''}` }
}

function daysUntil(dateString, today) {
  return Math.round((Date.parse(dateString + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / DAY)
}

// Alles wat binnen `days` dagen verloopt (of al verlopen is), gesorteerd op datum.
export async function expiringItems({ days = WARN_DAYS, today = dateNL(Date.now()) } = {}) {
  const supabase = getSupabase()
  const [clients, licenses, domains, assets] = await Promise.all([
    supabase.from('clients').select('id, name, active'),
    supabase.from('client_licenses').select('*'),
    supabase.from('client_domains').select('*'),
    supabase.from('assets').select('id, client_id, type, brand_model, asset_tag, warranty_until, status')
  ])
  const clientName = new Map((clients.data || []).map(c => [c.id, c.name]))
  const inactive = new Set((clients.data || []).filter(c => !c.active).map(c => c.id))
  const items = []
  const add = (kind, row, label, date, extra = {}) => {
    if (!date || inactive.has(row.client_id)) return
    const left = daysUntil(date, today)
    if (left <= days) items.push({ kind, id: row.id, client_id: row.client_id ?? null, client_name: clientName.get(row.client_id) || null, label, expires_on: date, days_left: left, ...extra })
  }
  for (const l of licenses.data || []) {
    const r = normalizeLicense(l)
    add('licentie', r, `${r.product}${r.quantity ? ` (${r.quantity}x)` : ''}`, r.expires_on, { auto_renew: r.auto_renew })
  }
  for (const d of domains.data || []) {
    const r = normalizeDomainRow(d)
    add('domein', r, r.domain, r.expires_on)
    if (r.ssl_check && r.ssl_expires_at) add('ssl', r, r.domain, dateNL(r.ssl_expires_at), { error: r.ssl_error })
    else if (r.ssl_check && r.ssl_error && !inactive.has(r.client_id)) {
      // Geen certificaat te lezen: altijd tonen, bovenaan.
      items.push({ kind: 'ssl', id: r.id, client_id: r.client_id, client_name: clientName.get(r.client_id) || null, label: r.domain, expires_on: null, days_left: null, error: r.ssl_error })
    }
  }
  for (const a of assets.data || []) {
    if (a.status === 'Afgeschreven') continue
    add('garantie', a, `${a.type} ${a.brand_model}${a.asset_tag ? ` (${a.asset_tag})` : ''}`, day(a.warranty_until))
  }
  const order = x => (x.days_left === null ? -Infinity : x.days_left)
  return items.sort((a, b) => order(a) - order(b) || a.label.localeCompare(b.label))
}
