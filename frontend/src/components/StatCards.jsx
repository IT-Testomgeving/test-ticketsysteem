import { STATUSES } from '../lib/constants'

export default function StatCards({ tickets, filter, onFilter }) {
  const items = [
    { status: 'Alle', count: tickets.length },
    ...STATUSES.map(status => ({ status, count: tickets.filter(t => t.status === status).length })),
  ]

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {items.map(({ status, count }) => {
        const active = filter === status
        return (
          <button
            key={status}
            type="button"
            onClick={() => onFilter(status)}
            aria-pressed={active}
            className={`rounded-2xl p-4 text-left shadow-sm ring-1 transition ${
              active ? 'bg-navy text-white ring-navy' : 'bg-white text-navy ring-slate-200 hover:ring-navy/40'
            }`}
          >
            <div className={`text-3xl font-bold ${active ? 'text-lime' : ''}`}>{count}</div>
            <div className={`mt-1 text-sm ${active ? 'text-slate-200' : 'text-slate-600'}`}>{status}</div>
          </button>
        )
      })}
    </div>
  )
}
