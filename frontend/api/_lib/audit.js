// Auditlog: wie heeft wat aangemaakt, gewijzigd of verwijderd in klanten, contracten en instellingen.
// De router roept withAudit aan rond elke wijzigende aanvraag op een route uit AUDITED.
import { getSupabase, parseId, methodNotAllowed, dbError } from './supabase.js'
import { requireUser, isUuid } from './auth.js'

const name = r => r?.name
// pattern -> { entity, table, label, client, item (true = :id is dit record), key }
export const AUDITED = {
  clients: { entity: 'Klant', table: 'clients', label: name, client: r => r.id },
  'clients/:id': { entity: 'Klant', table: 'clients', label: name, client: r => r.id, item: true },
  'clients/:id/contacts': { entity: 'Contactpersoon', table: 'client_contacts', label: name },
  'contacts/:id': { entity: 'Contactpersoon', table: 'client_contacts', label: name, item: true },
  'clients/:id/contracts': { entity: 'Contract', table: 'client_contracts', label: name },
  'contracts/:id': { entity: 'Contract', table: 'client_contracts', label: name, item: true },
  'clients/:id/bundles': { entity: 'Strippenkaart', table: 'hour_bundles', label: r => `${r.hours} uur` },
  'bundles/:id': { entity: 'Strippenkaart', table: 'hour_bundles', label: r => `${r.hours} uur`, item: true },
  'clients/:id/licenses': { entity: 'Licentie', table: 'client_licenses', label: r => r.product },
  'licenses/:id': { entity: 'Licentie', table: 'client_licenses', label: r => r.product, item: true },
  'clients/:id/domains': { entity: 'Domein', table: 'client_domains', label: r => r.domain },
  'domains/:id': { entity: 'Domein', table: 'client_domains', label: r => r.domain, item: true },
  'clients/:id/docs': { entity: 'Documentatie', table: 'client_docs', label: () => 'Netwerk & omgeving', key: 'client_id', item: true },
  'clients/:id/doc-pages': { entity: 'Documentatiepagina', table: 'client_doc_pages', label: r => r.title },
  'doc-pages/:id': { entity: 'Documentatiepagina', table: 'client_doc_pages', label: r => r.title, item: true },
  'clients/:id/suppliers': { entity: 'Leverancier', table: 'client_suppliers', label: name },
  'suppliers/:id': { entity: 'Leverancier', table: 'client_suppliers', label: name, item: true },
  'clients/:id/password-refs': { entity: 'Wachtwoordverwijzing', table: 'client_password_refs', label: name },
  'password-refs/:id': { entity: 'Wachtwoordverwijzing', table: 'client_password_refs', label: name, item: true },
  categories: { entity: 'Categorie', table: 'categories', label: name },
  'categories/:id': { entity: 'Categorie', table: 'categories', label: name, item: true },
  users: { entity: 'Gebruiker', table: 'profiles', label: r => r.full_name || r.email },
  'users/:id': { entity: 'Gebruiker', table: 'profiles', label: r => r.full_name || r.email, item: true },
  'days-off': { entity: 'Vrije dag', table: 'days_off', label: r => `${r.label || ''} ${String(r.day || '').slice(0, 10)}`.trim(), queryId: true },
  templates: { entity: 'Sjabloon', table: 'templates', label: name },
  'templates/:id': { entity: 'Sjabloon', table: 'templates', label: name, item: true },
  recurring: { entity: 'Terugkerende taak', table: 'recurring_tasks', label: r => r.title },
  'recurring/:id': { entity: 'Terugkerende taak', table: 'recurring_tasks', label: r => r.title, item: true },
  'project-templates': { entity: 'Projectsjabloon', table: 'project_templates', label: name },
  'project-templates/:id': { entity: 'Projectsjabloon', table: 'project_templates', label: name, item: true }
}

const MUTATING = ['POST', 'PATCH', 'PUT', 'DELETE']
const IGNORED_FIELDS = new Set(['updated_at', 'updated_by', 'created_at', 'created_by', 'ssl_checked_at', 'ssl_expires_at', 'ssl_issuer', 'ssl_error', 'notify'])
const MAX_VALUE = 300

function short(value) {
  if (value === undefined) return null
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > MAX_VALUE ? text.slice(0, MAX_VALUE) + '…' : value
}

// Velden die verschillen tussen voor en na (bij aanmaken: alle gevulde velden).
export function diff(before, after) {
  const changes = {}
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})])
  for (const key of keys) {
    if (IGNORED_FIELDS.has(key) || key === 'id') continue
    const a = before ? before[key] ?? null : null
    const b = after ? after[key] ?? null : null
    if (JSON.stringify(a) === JSON.stringify(b)) continue
    if (!before && (b === null || b === '' || (Array.isArray(b) && !b.length))) continue
    changes[key] = [short(a), short(b)]
  }
  return changes
}

async function fetchRow(table, column, value) {
  if (value === null || value === undefined) return null
  const { data, error } = await getSupabase().from(table).select('*').eq(column, value).maybeSingle()
  return error ? null : data
}

function idValue(config, value) {
  return config.table === 'profiles' ? (isUuid(value) ? value : null) : parseId(value)
}

// Voert de route uit en legt een geslaagde wijziging vast.
export async function withAudit(pattern, handler, req, res) {
  const config = AUDITED[pattern]
  if (!config || !MUTATING.includes(req.method)) return handler(req, res)

  const key = config.key || 'id'
  const targetId = config.item ? idValue(config, req.query.id) : config.queryId && req.method === 'DELETE' ? parseId(req.query.id) : null
  const before = targetId !== null ? await fetchRow(config.table, key, targetId) : null

  let code = 200
  let body = null
  const status = res.status.bind(res)
  const json = res.json.bind(res)
  res.status = c => { code = c; return status(c) }
  res.json = b => { body = b; return json(b) }

  const result = await handler(req, res)

  try {
    const actor = req.authUser
    if (actor && code >= 200 && code < 300) {
      let after = null
      let action = req.method === 'DELETE' ? 'verwijderd' : 'gewijzigd'
      if (req.method !== 'DELETE') {
        if (targetId !== null) after = await fetchRow(config.table, key, targetId)
        else if (body && body.id !== undefined) {
          after = await fetchRow(config.table, 'id', body.id)
          action = 'aangemaakt'
        }
        if (!before && after && config.item) action = 'aangemaakt'
      }
      const row = after || before
      if (row) {
        const changes = diff(before, after)
        if (action !== 'gewijzigd' || Object.keys(changes).length) {
          const clientId = config.client ? config.client(row) : row.client_id ?? (pattern.startsWith('clients/:id') ? parseId(req.query.id) : null)
          const { error } = await getSupabase().from('audit_log').insert({
            actor_id: actor.id,
            action,
            entity: config.entity,
            entity_id: String(row[key] ?? row.id ?? ''),
            label: String(config.label(row) || '').slice(0, 200) || null,
            client_id: clientId ?? null,
            changes
          })
          if (error) console.error('Auditlog schrijven mislukt:', error.message)
        }
      }
    }
  } catch (err) {
    console.error('Auditlog mislukt:', err.message)
  }
  return result
}

// GET /api/audit?entity=&actor=&client_id=&before=<id>&limit=
export async function auditLog(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500)
    let query = getSupabase().from('audit_log').select('*')
    if (req.query.entity) query = query.eq('entity', String(req.query.entity))
    if (req.query.actor) {
      if (!isUuid(req.query.actor)) return res.status(400).json({ error: 'Onbekende collega' })
      query = query.eq('actor_id', req.query.actor)
    }
    if (req.query.client_id) {
      const clientId = parseId(req.query.client_id)
      if (!clientId) return res.status(400).json({ error: 'Ongeldige klant' })
      query = query.eq('client_id', clientId)
    }
    if (req.query.before) {
      const before = parseId(req.query.before)
      if (!before) return res.status(400).json({ error: 'Ongeldige positie' })
      query = query.lt('id', before)
    }
    const { data, error } = await query.order('id', { ascending: false }).limit(limit + 1)
    if (error) return dbError(res, error)
    return res.status(200).json({ items: data.slice(0, limit), more: data.length > limit })
  } catch (err) {
    return dbError(res, err)
  }
}
