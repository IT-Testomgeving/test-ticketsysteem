import { useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { CLOSED_STATUSES } from './sla.js'

const LABELS = {
  gerelateerd: 'Gerelateerd aan',
  dubbel_van: 'Dit ticket is dubbel van',
  heeft_dubbel: 'Dubbel van dit ticket:'
}

export default function TicketLinks({ ticket, links, tickets, onOpenTicket, onChanged }) {
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState('')
  const [kind, setKind] = useState('gerelateerd')
  const [close, setClose] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const linkedIds = new Set(links.map(l => l.other.id))
  const term = search.trim().toLowerCase().replace(/^#/, '')
  const candidates = tickets
    .filter(t => t.id !== ticket.id && !linkedIds.has(t.id))
    .filter(t => !term || String(t.id) === term || t.title.toLowerCase().includes(term))
    .slice(0, 50)

  async function add(e) {
    e.preventDefault()
    if (!target) return setError('Kies een ticket.')
    setBusy(true)
    setError('')
    try {
      const response = await apiFetch(`/api/tickets/${ticket.id}/links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ linked_ticket_id: Number(target), kind, close: kind === 'dubbel' && close })
      })
      if (!response.ok) throw new Error(await readError(response, 'Koppelen mislukt.'))
      setTarget('')
      setSearch('')
      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(link) {
    const response = await apiFetch(`/api/links/${link.id}`, { method: 'DELETE' })
    if (!response.ok) return setError(await readError(response, 'Verwijderen mislukt.'))
    onChanged()
  }

  const isDuplicate = links.some(l => l.relation === 'dubbel_van')

  return (
    <section className="bg-white rounded-xl shadow p-4">
      <h3 className="text-[15px] font-semibold mb-3">Gekoppelde tickets ({links.length})</h3>
      {error && <p role="alert" className="bg-red-100 text-red-800 p-2 rounded text-sm mb-3">{error}</p>}

      {links.length > 0 && (
        <ul className="divide-y border rounded-lg mb-4 text-sm">
          {links.map(link => (
            <li key={link.id} className="flex items-center gap-3 p-2">
              <span className="text-slate-500 shrink-0">{LABELS[link.relation]}</span>
              <button type="button" onClick={() => onOpenTicket(link.other.id)}
                className="flex-1 min-w-0 text-left text-blue-700 hover:underline truncate cursor-pointer">
                #{link.other.id} {link.other.title}
              </button>
              {link.other.status && (
                <span className={`text-xs rounded-full px-2 py-0.5 shrink-0 ${
                  CLOSED_STATUSES.includes(link.other.status) ? 'bg-slate-100 text-slate-600' : 'bg-blue-100 text-blue-800'
                }`}>{link.other.status}</span>
              )}
              <button type="button" onClick={() => remove(link)} aria-label={`Koppeling met #${link.other.id} verwijderen`}
                className="text-red-700 px-2 rounded hover:bg-red-50 cursor-pointer">×</button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="space-y-2">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Soort koppeling">
          {[['gerelateerd', 'Gerelateerd'], ['dubbel', 'Dit ticket is een dubbel']].map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={kind === value} disabled={value === 'dubbel' && isDuplicate}
              onClick={() => setKind(value)}
              className={`rounded-full px-3 py-1 text-sm border cursor-pointer disabled:opacity-40 ${kind === value ? 'bg-blue-600 text-white border-[#101D35]' : ''}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <input className="border rounded-md px-2.5 py-1.5 text-sm w-40" placeholder="Zoek #nummer of titel" aria-label="Zoek ticket om te koppelen"
            value={search} onChange={e => setSearch(e.target.value)} />
          <select className="border rounded-md px-2.5 py-1.5 text-sm flex-1 min-w-48" aria-label="Ticket om te koppelen" value={target} onChange={e => setTarget(e.target.value)}>
            <option value="">{kind === 'dubbel' ? 'Origineel ticket kiezen...' : 'Ticket kiezen...'}</option>
            {candidates.map(t => <option key={t.id} value={t.id}>#{t.id} {t.title}</option>)}
          </select>
          <button disabled={busy} className="bg-blue-600 text-white rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50 cursor-pointer">Koppelen</button>
        </div>
        {kind === 'dubbel' && (
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={close} onChange={e => setClose(e.target.checked)} />
            Dit ticket meteen sluiten
          </label>
        )}
      </form>
    </section>
  )
}
