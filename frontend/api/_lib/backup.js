import { getSupabase } from './supabase.js'
import { todayNL } from './recurring.js'

// Alle tabellen met gegevens. Bestanden van bijlagen staan in Supabase Storage en zitten
// niet in de export (wel hun gegevens: naam, grootte, ticket).
export const BACKUP_TABLES = [
  'profiles', 'clients', 'client_contacts', 'categories', 'days_off',
  'tickets', 'ticket_comments', 'ticket_events', 'ticket_attachments', 'ticket_links',
  'assets', 'ticket_assets', 'time_entries', 'kb_articles', 'recurring_tasks', 'notifications',
  'client_contracts', 'hour_bundles', 'client_licenses', 'client_domains', 'templates', 'ticket_checklist_items', 'visits', 'saved_views', 'client_docs', 'client_doc_pages', 'client_suppliers', 'client_password_refs', 'projects', 'project_phases', 'project_templates', 'user_absences', 'audit_log', 'work_orders'
]

const PAGE = 1000

async function fetchAll(table) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await getSupabase().from(table).select('*').range(from, from + PAGE - 1)
    if (error) return { error }
    rows.push(...data)
    if (data.length < PAGE) return { data: rows }
  }
}

export async function exportAll() {
  const data = {}
  const missing = []
  for (const table of BACKUP_TABLES) {
    const result = await fetchAll(table)
    if (result.error) missing.push(table)
    else data[table] = result.data
  }
  return {
    meta: {
      created_at: new Date().toISOString(),
      date: todayNL(),
      application: 'ICTmyday Ticketsysteem',
      counts: Object.fromEntries(Object.entries(data).map(([t, rows]) => [t, rows.length])),
      missing_tables: missing
    },
    data
  }
}

export function backupConfig() {
  const repo = process.env.BACKUP_GITHUB_REPO || ''
  const token = process.env.BACKUP_GITHUB_TOKEN || ''
  return { repo, configured: Boolean(repo && token && /^[\w.-]+\/[\w.-]+$/.test(repo)) }
}

async function github(path, options = {}) {
  return fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.BACKUP_GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'ictmyday-ticketsysteem',
      ...(options.body ? { 'Content-Type': 'application/json' } : {})
    },
    signal: AbortSignal.timeout(20000)
  })
}

// Schrijft de export naar de privé back-uprepository. Weigert als die repo openbaar is.
export async function backupToGitHub() {
  const { repo, configured } = backupConfig()
  if (!configured) return { status: 'overgeslagen', detail: 'Niet ingesteld (BACKUP_GITHUB_REPO en BACKUP_GITHUB_TOKEN)' }

  const info = await github(`/repos/${repo}`)
  if (!info.ok) throw new Error(`Repository ${repo} niet bereikbaar (${info.status})`)
  const repoData = await info.json()
  if (!repoData.private) throw new Error(`Repository ${repo} is openbaar; back-up geweigerd`)

  const backup = await exportAll()
  const [y, m] = backup.meta.date.split('-')
  const path = `backups/${y}/${m}/ticketsysteem-${backup.meta.date}.json`
  const content = Buffer.from(JSON.stringify(backup, null, 1)).toString('base64')

  // Bestaat het bestand van vandaag al (tweede run)? Dan overschrijven met de sha.
  let sha
  const existing = await github(`/repos/${repo}/contents/${path}`)
  if (existing.ok) sha = (await existing.json()).sha

  const put = await github(`/repos/${repo}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({ message: `Back-up ${backup.meta.date}`, content, ...(sha ? { sha } : {}) })
  })
  if (!put.ok) {
    let msg = ''
    try { msg = (await put.json()).message } catch { /* geen details */ }
    throw new Error(`Opslaan in GitHub mislukt (${put.status}${msg ? `: ${msg}` : ''})`)
  }

  const total = Object.values(backup.meta.counts).reduce((a, b) => a + b, 0)
  const note = backup.meta.missing_tables.length ? `; ontbrekend: ${backup.meta.missing_tables.join(', ')}` : ''
  return { status: 'ok', detail: `${path} (${total} regels${note})` }
}
