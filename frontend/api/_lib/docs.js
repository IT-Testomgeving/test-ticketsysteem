// IT-documentatie per klant: vaste gegevens, vrije pagina's, leveranciers en wachtwoordverwijzingen.
// Wachtwoorden zelf horen hier nooit in: alleen een verwijzing naar de kluis waar ze staan.
import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from './supabase.js'
import { requireUser } from './auth.js'
import { clientCollection, itemRoute } from './crud.js'

// Vaste velden: [kolom, label, maximale lengte]
export const DOC_FIELDS = [
  ['isp', 'Internetprovider', 120],
  ['connection', 'Verbinding', 120],
  ['ip_range', 'IP-reeks', 120],
  ['gateway', 'Gateway', 60],
  ['router', 'Router/firewall', 200],
  ['wifi_name', 'Wifi-netwerk', 200],
  ['domain', 'Domein', 200],
  ['dns_host', 'DNS beheerd bij', 120],
  ['mail_env', 'Mailomgeving', 200],
  ['backup', 'Back-up', 300],
  ['remote_access', 'Beheer op afstand', 200],
  ['notes', 'Notities', 4000]
]

// "wachtwoord: geheim123", "pw=..." of "password ..." herkennen.
const SECRET_RE = /\b(wachtwoord|password|passwd|pwd|pw|ww|pincode|wifi-?sleutel|wpa-?sleutel)\b\s*[:=]\s*\S/i
export function looksLikeSecret(text) {
  return typeof text === 'string' && SECRET_RE.test(text)
}
const SECRET_ERROR = 'Het lijkt erop dat hier een wachtwoord staat. Zet wachtwoorden in de kluis en leg hier alleen vast waar ze staan.'

// Algemene parser op basis van een veldlijst: [kolom, label, max, verplicht]
export function makeParser(fields, { url = [], email = [] } = {}) {
  return function parse(body, { partial = false } = {}) {
    const b = body || {}
    const out = {}
    for (const [key, label, max, required] of fields) {
      if (partial && !(key in b)) continue
      if (!(key in b) || b[key] === null || b[key] === undefined || b[key] === '') {
        if (required) return { error: `${label} is verplicht` }
        if (key in b) out[key] = null
        continue
      }
      if (typeof b[key] !== 'string') return { error: `Ongeldige waarde voor ${label.toLowerCase()}` }
      const v = b[key].trim()
      if (!v && required) return { error: `${label} is verplicht` }
      if (v.length > max) return { error: `${label} is te lang (max. ${max} tekens)` }
      if (v && url.includes(key) && !/^https?:\/\/\S+$/i.test(v)) return { error: `${label} moet beginnen met http:// of https://` }
      if (v && email.includes(key) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { error: `Ongeldig e-mailadres bij ${label.toLowerCase()}` }
      if (looksLikeSecret(v)) return { error: SECRET_ERROR }
      out[key] = v || null
    }
    return { value: out }
  }
}

export const parseDocFields = makeParser(DOC_FIELDS)

const PAGE_FIELDS = [['title', 'Titel', 120, true], ['body', 'Inhoud', 20000]]
const SUPPLIER_FIELDS = [
  ['name', 'Naam', 120, true], ['supplies', 'Levert', 200], ['contact_name', 'Contactpersoon', 120],
  ['phone', 'Telefoon', 40], ['email', 'E-mail', 254], ['customer_number', 'Klantnummer', 80],
  ['portal_url', 'Portaal', 500], ['notes', 'Notities', 1000]
]
const PASSWORD_REF_FIELDS = [
  ['name', 'Naam', 120, true], ['vault', 'Kluis', 80, true], ['location', 'Map of item in de kluis', 200],
  ['url', 'Link', 500], ['notes', 'Notities', 500]
]

export const parsePage = makeParser(PAGE_FIELDS)
export const parseSupplier = makeParser(SUPPLIER_FIELDS, { url: ['portal_url'], email: ['email'] })
export const parsePasswordRef = makeParser(PASSWORD_REF_FIELDS, { url: ['url'] })

const same = row => row
const pageConfig = { table: 'client_doc_pages', parse: parsePage, normalize: same, order: 'title', notFound: 'Pagina niet gevonden', stampUser: true }
const supplierConfig = { table: 'client_suppliers', parse: parseSupplier, normalize: same, order: 'name', notFound: 'Leverancier niet gevonden' }
const passwordRefConfig = { table: 'client_password_refs', parse: parsePasswordRef, normalize: same, order: 'name', notFound: 'Verwijzing niet gevonden' }

export const clientDocPages = clientCollection(pageConfig)
export const docPage = itemRoute(pageConfig)
export const clientSuppliers = clientCollection(supplierConfig)
export const supplier = itemRoute(supplierConfig)
export const clientPasswordRefs = clientCollection(passwordRefConfig)
export const passwordRef = itemRoute(passwordRefConfig)

function emptyFields() {
  return Object.fromEntries(DOC_FIELDS.map(([key]) => [key, null]))
}

// Alles van één klant in één keer (voor de klantpagina en het ticket).
export async function loadClientDocs(clientId) {
  const supabase = getSupabase()
  const [fields, pages, suppliers, refs] = await Promise.all([
    supabase.from('client_docs').select('*').eq('client_id', clientId).maybeSingle(),
    supabase.from('client_doc_pages').select('id, title, updated_at, updated_by, created_at').eq('client_id', clientId).order('title', { ascending: true }),
    supabase.from('client_suppliers').select('*').eq('client_id', clientId).order('name', { ascending: true }),
    supabase.from('client_password_refs').select('*').eq('client_id', clientId).order('name', { ascending: true })
  ])
  const err = fields.error || pages.error || suppliers.error || refs.error
  if (err) throw err
  return {
    fields: { ...emptyFields(), ...(fields.data || {}) },
    pages: pages.data,
    suppliers: suppliers.data,
    password_refs: refs.data
  }
}

// GET /api/clients/:id/docs -> alles; PUT -> vaste gegevens opslaan
export async function clientDocs(req, res) {
  if (!['GET', 'PUT'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PUT'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const clientId = parseId(req.query.id)
    if (!clientId) return res.status(400).json({ error: 'Ongeldige klant' })
    const supabase = getSupabase()
    const { data: client, error: clientError } = await supabase.from('clients').select('id').eq('id', clientId).maybeSingle()
    if (clientError) return dbError(res, clientError)
    if (!client) return res.status(404).json({ error: 'Klant niet gevonden' })

    if (req.method === 'PUT') {
      const parsed = parseDocFields(readBody(req), { partial: true })
      if (parsed.error) return res.status(400).json({ error: parsed.error })
      const { error } = await supabase.from('client_docs').upsert({
        ...parsed.value, client_id: clientId, updated_at: new Date().toISOString(), updated_by: user.id
      }, { onConflict: 'client_id' })
      if (error) return dbError(res, error)
    }
    return res.status(200).json(await loadClientDocs(clientId))
  } catch (err) {
    return dbError(res, err)
  }
}

// GET /api/doc-pages/:id -> volledige pagina (de lijst bevat alleen titels)
export async function docPageWithGet(req, res) {
  if (req.method !== 'GET') return docPage(req, res)
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const { data, error } = await getSupabase().from('client_doc_pages').select('*').eq('id', id).maybeSingle()
    if (error) return dbError(res, error)
    if (!data) return res.status(404).json({ error: 'Pagina niet gevonden' })
    return res.status(200).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
