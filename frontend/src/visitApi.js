import { apiFetch, readError } from './auth.js'

// Opslaan; geeft { visit, warning } of { error }.
export async function saveVisit(id, body) {
  const response = await apiFetch(id ? `/api/visits/${id}` : '/api/visits', {
    method: id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!response.ok) return { error: await readError(response, 'Opslaan mislukt.') }
  const visit = await response.json()
  const warning = visit.conflicts?.length
    ? `Let op: deze collega heeft op dat moment al ${visit.conflicts.length === 1 ? 'een ander bezoek' : `${visit.conflicts.length} andere bezoeken`}.`
    : null
  return { visit, warning }
}

export async function deleteVisit(id) {
  const response = await apiFetch(`/api/visits/${id}`, { method: 'DELETE' })
  if (!response.ok) return { error: await readError(response, 'Verwijderen mislukt.') }
  return {}
}
