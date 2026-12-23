import { useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { CLOSED_STATUSES } from './sla.js'

// Dit (dubbele) ticket samenvoegen in een ander ticket.
export default function TicketMerge({ ticket, tickets, clientName, onMerged }) {
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Open tickets; die van dezelfde klant bovenaan.
  const options = tickets
    .filter(t => t.id !== ticket.id && !CLOSED_STATUSES.includes(t.status))
    .sort((a, b) => Number(b.client_id === ticket.client_id && !!ticket.client_id) - Number(a.client_id === ticket.client_id && !!ticket.client_id) || b.id - a.id)

  async function merge(e) {
    e.preventDefault()
    const into = tickets.find(t => t.id === Number(target))
    if (!into || !window.confirm(`Ticket #${ticket.id} samenvoegen in #${into.id} "${into.title}"?\n\nNotities, uren, bijlagen, checklist, apparaten en bezoeken gaan mee. #${ticket.id} wordt gesloten.`)) return
    setBusy(true)
    setError('')
    const response = await apiFetch(`/api/tickets/${ticket.id}/merge`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ into: into.id }) })
    setBusy(false)
    if (!response.ok) return setError(await readError(response, 'Samenvoegen mislukt.'))
    onMerged(into.id)
  }

  if (CLOSED_STATUSES.includes(ticket.status) && !open) return null
  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Samenvoegen">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-sm text-blue-700 underline cursor-pointer">
          Dit ticket is dubbel? Samenvoegen met een ander ticket
        </button>
      ) : (
        <form onSubmit={merge} className="space-y-2">
          <h3 className="text-[15px] font-semibold">Samenvoegen</h3>
          <p className="text-sm text-slate-600">Kies het ticket dat blijft. Alles van #{ticket.id} gaat daarheen en #{ticket.id} wordt gesloten met een verwijzing.</p>
          <select className="w-full border rounded-md px-2.5 py-1.5" aria-label="Samenvoegen in" required value={target} onChange={e => setTarget(e.target.value)}>
            <option value="">Kies een ticket...</option>
            {options.map(t => (
              <option key={t.id} value={t.id}>#{t.id} {t.title}{t.client_id ? ` – ${clientName(t.client_id)}` : ''}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <button disabled={busy || !target} className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer">{busy ? 'Bezig...' : 'Samenvoegen'}</button>
            <button type="button" onClick={() => { setOpen(false); setError('') }} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
          </div>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </form>
      )}
    </section>
  )
}
