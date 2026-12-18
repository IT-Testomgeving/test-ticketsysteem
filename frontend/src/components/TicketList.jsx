import { useState } from 'react'
import { STATUSES } from '../lib/constants'
import TicketCard from './TicketCard'
import { Card, inputClass } from './ui'

export default function TicketList({ tickets, loading, filter, onFilter, className = '', ...cardHandlers }) {
  const [search, setSearch] = useState('')

  const query = search.trim().toLowerCase()
  const visible = tickets.filter(
    t =>
      (filter === 'Alle' || t.status === filter) &&
      `${t.title} ${t.description ?? ''} #${t.id}`.toLowerCase().includes(query),
  )

  return (
    <Card className={className}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-bold">
          Tickets <span className="text-slate-400">({visible.length})</span>
        </h3>
        <select
          className={inputClass}
          aria-label="Filter op status"
          value={filter}
          onChange={e => onFilter(e.target.value)}
        >
          {['Alle', ...STATUSES].map(s => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      <input
        type="search"
        className={`${inputClass} mb-5 w-full`}
        placeholder="Zoek op titel, omschrijving of nummer..."
        aria-label="Zoek tickets"
        value={search}
        onChange={e => setSearch(e.target.value)}
      />

      <div className="space-y-3">
        {visible.map(ticket => (
          <TicketCard key={ticket.id} ticket={ticket} {...cardHandlers} />
        ))}

        {!loading && visible.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            Geen tickets gevonden.
          </p>
        )}
        {loading && <p className="text-sm text-slate-500">Tickets laden...</p>}
      </div>
    </Card>
  )
}
