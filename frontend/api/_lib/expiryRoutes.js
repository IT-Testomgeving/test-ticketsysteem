// Handlers voor licenties, domeinen en 'verloopt binnenkort' (de routebestanden verwijzen hiernaar).
import { getSupabase, parseId, methodNotAllowed, dbError } from './supabase.js'
import { requireUser } from './auth.js'
import { parseLicense, normalizeLicense, parseDomain, normalizeDomainRow, checkDomain, expiringItems, WARN_DAYS } from './expiry.js'
import { clientCollection, itemRoute } from './crud.js'

const licenseConfig = { table: 'client_licenses', parse: parseLicense, normalize: normalizeLicense, order: 'product', notFound: 'Licentie niet gevonden' }
export const clientLicenses = clientCollection(licenseConfig)
export const license = itemRoute(licenseConfig)

async function conflict(value, id) {
  if (!value.domain) return null
  const { data } = await getSupabase().from('client_domains').select('id').eq('domain', value.domain).maybeSingle()
  return data && data.id !== id ? 'Dit domein staat al in het systeem' : null
}

const domainConfig = { table: 'client_domains', parse: parseDomain, normalize: normalizeDomainRow, order: 'domain', notFound: 'Domein niet gevonden', conflict }
// Nieuw domein met SSL-controle: meteen controleren.
export const clientDomains = clientCollection({
  ...domainConfig,
  afterCreate: row => (row.ssl_check === false ? row : checkDomain(row).catch(() => row))
})
export const domain = itemRoute(domainConfig)

// POST /api/domains/:id/check -> SSL nu controleren
export async function domainCheck(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const { data, error } = await getSupabase().from('client_domains').select('*').eq('id', id).maybeSingle()
    if (error) return dbError(res, error)
    if (!data) return res.status(404).json({ error: 'Domein niet gevonden' })
    return res.status(200).json(await checkDomain(data))
  } catch (err) {
    return dbError(res, err)
  }
}

// GET /api/expiring?days=30 -> licenties, domeinen, SSL en garantie die (bijna) verlopen
export async function expiring(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const days = req.query?.days === undefined ? WARN_DAYS : Number(req.query.days)
    if (!Number.isInteger(days) || days < 0 || days > 3650) return res.status(400).json({ error: 'Ongeldig aantal dagen' })
    return res.status(200).json({ days, items: await expiringItems({ days }) })
  } catch (err) {
    return dbError(res, err)
  }
}
