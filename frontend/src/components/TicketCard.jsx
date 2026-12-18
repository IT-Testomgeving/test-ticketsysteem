import { STATUSES } from '../lib/constants'
import { Button, PriorityBadge, StatusBadge, inputClass } from './ui'

function formatDate(value) {
  if (!value) return ''
  // SQLite CURRENT_TIMESTAMP is UTC zonder tijdzone-aanduiding
  const date = new Date(`${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' })
}

export default function TicketCard({ ticket, onStatusChange, onEdit, onDelete }) {
  return (
    <article className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300 hover:shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono">#{ticket.id}</span>
            {ticket.created_at && <span>· {formatDate(ticket.created_at)}</span>}
          </div>
          <h4 className="mt-1 font-bold break-words">{ticket.title}</h4>
        </div>
        <div className="flex gap-2">
          <PriorityBadge priority={ticket.priority} />
          <StatusBadge status={ticket.status} />
        </div>
      </div>

      {ticket.description && (
        <p className="mt-2 text-sm whitespace-pre-wrap break-words text-slate-600">{ticket.description}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <select
          className={`${inputClass} py-2`}
          aria-label={`Status ticket ${ticket.id}`}
          value={ticket.status}
          onChange={e => onStatusChange(ticket.id, e.target.value)}
        >
          {STATUSES.map(s => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <Button type="button" onClick={() => onEdit(ticket)}>
          Bewerken
        </Button>
        <Button type="button" variant="danger" onClick={() => onDelete(ticket.id)}>
          Verwijderen
        </Button>
      </div>
    </article>
  )
}
