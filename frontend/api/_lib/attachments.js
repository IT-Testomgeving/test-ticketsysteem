import { randomUUID } from 'node:crypto'
import { getSupabase } from './supabase.js'

export const BUCKET = 'ticket-bijlagen'
export const MAX_BYTES = 10 * 1024 * 1024
export const MAX_PER_TICKET = 20

export const ALLOWED_EXTENSIONS = [
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'heic',
  'pdf', 'txt', 'log', 'csv',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
  'zip', 'eml', 'msg'
]

export function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(name || '')
  return match ? match[1].toLowerCase() : ''
}

// Veilige bestandsnaam voor het opslagpad; de originele naam bewaren we apart.
export function safeName(name) {
  const ext = extensionOf(name)
  const base = (name || 'bestand')
    .replace(/\.[^.]*$/, '')
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'bestand'
  return ext ? `${base}.${ext}` : base
}

export function cleanDisplayName(name) {
  return String(name || '')
    // eslint-disable-next-line no-control-regex -- stuurtekens bewust verwijderen
    .replace(/[\u0000-\u001f\u007f/\\]/g, '')
    .trim()
    .slice(0, 200)
}

export function newStoragePath(ticketId, name) {
  return `${ticketId}/${randomUUID()}-${safeName(name)}`
}

// Zoekt het geüploade bestand op in de opslag en geeft de metadata terug.
export async function findStoredObject(path) {
  const slash = path.lastIndexOf('/')
  const folder = path.slice(0, slash)
  const name = path.slice(slash + 1)

  const { data, error } = await getSupabase().storage.from(BUCKET).list(folder, { search: name, limit: 10 })
  if (error) throw error
  return (data || []).find(item => item.name === name) || null
}

export async function removeStoredObjects(paths) {
  if (!paths.length) return
  const { error } = await getSupabase().storage.from(BUCKET).remove(paths)
  if (error) console.error('Bestanden verwijderen uit opslag mislukt:', error.message)
}

// Mag deze gebruiker de bijlage verwijderen? ICT en beheerders altijd, anderen alleen hun eigen.
export function canDeleteAttachment(user, attachment) {
  return user.role !== 'medewerker' || attachment.uploaded_by === user.id
}
