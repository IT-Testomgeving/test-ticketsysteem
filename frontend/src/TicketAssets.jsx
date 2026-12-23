import { useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { warrantyBadge, assetLabel } from './assets.js'
import TypeIcon from './TypeIcon.jsx'

export default function TicketAssets({ ticket, linked, assets, onChanged }) {
  const [choice, setChoice] = useState('')
  const [error, setError] = useState('')

  const linkedIds = new Set(linked.map(a => a.id))
  const options = assets
    .filter(a => !linkedIds.has(a.id) && a.status !== 'Afgeschreven')
    .filter(a => !ticket.client_id || a.client_id === ticket.client_id)

  async function add(e) {
    e.preventDefault()
    if (!choice) return
    setError('')
    const response = await apiFetch(`/api/tickets/${ticket.id}/assets`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ asset_id: Number(choice) })
    })
    if (!response.ok) return setError(await readError(response, 'Koppelen mislukt.'))
    setChoice('')
    onChanged()
  }

  async function remove(asset) {
    const response = await apiFetch(`/api/tickets/${ticket.id}/assets?asset_id=${asset.id}`, { method: 'DELETE' })
    if (!response.ok) return setError(await readError(response, 'Ontkoppelen mislukt.'))
    onChanged()
  }

  return (
    <section className="bg-white rounded-xl shadow p-4">
      <h3 className="text-[15px] font-semibold mb-3">Apparaten ({linked.length})</h3>
      {error && <p role="alert" className="bg-red-100 text-red-800 p-2 rounded text-sm mb-3">{error}</p>}
      {linked.length > 0 && (
        <ul className="divide-y border rounded-lg mb-3 text-sm">
          {linked.map(a => {
            const badge = warrantyBadge(a)
            return (
              <li key={a.id} className="flex items-center gap-3 p-2">
                <TypeIcon type={a.type} />
                <span className="flex-1">
                  <b>{assetLabel(a)}</b>
                  <span className="block text-xs text-slate-500">
                    {a.serial_number ? `SN ${a.serial_number}` : 'Geen serienummer'}{a.warranty_until ? ` · garantie tot ${a.warranty_until}` : ''}
                  </span>
                </span>
                {badge && <span className={`text-xs rounded-full px-2 py-0.5 ${badge.tone}`}>{badge.text}</span>}
                <button type="button" onClick={() => remove(a)} aria-label={`${assetLabel(a)} ontkoppelen`}
                  className="text-red-700 px-2 rounded hover:bg-red-50 cursor-pointer">×</button>
              </li>
            )
          })}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2">
        <select className="border rounded-md px-2.5 py-1.5 text-sm flex-1" aria-label="Apparaat koppelen" value={choice} onChange={e => setChoice(e.target.value)}>
          <option value="">{options.length ? (ticket.client_id ? 'Apparaat van deze klant kiezen...' : 'Apparaat kiezen...') : 'Geen apparaten beschikbaar'}</option>
          {options.map(a => <option key={a.id} value={a.id}>{a.type} – {assetLabel(a)}{a.serial_number ? ` – SN ${a.serial_number}` : ''}</option>)}
        </select>
        <button disabled={!choice} className="bg-blue-600 text-white rounded-lg px-4 text-sm font-semibold disabled:opacity-50 cursor-pointer">Koppelen</button>
      </form>
    </section>
  )
}
