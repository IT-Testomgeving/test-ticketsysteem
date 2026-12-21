// Stuurt een seintje "ticket X is gewijzigd" naar het privé-kanaal 'tickets'.
// Alleen het nummer gaat mee, geen inhoud. Mislukt het, dan merkt niemand er
// iets van behalve dat collega's pas bij het volgende verversen bijwerken.

export const TOPIC = 'tickets'

export async function notifyChange(ticketId, kind = 'changed') {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  if (!url || !key || process.env.REALTIME_DISABLED === '1') return

  try {
    const response = await fetch(`${url.replace(/\/+$/, '')}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        messages: [{ topic: TOPIC, event: 'changed', payload: { id: ticketId, kind }, private: true }]
      }),
      signal: AbortSignal.timeout(1500)
    })
    if (!response.ok) console.error('Realtime-seintje mislukt:', response.status)
  } catch (err) {
    console.error('Realtime-seintje mislukt:', err.message)
  }
}
