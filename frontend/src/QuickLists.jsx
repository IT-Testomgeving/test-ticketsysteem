import { Star, Building2 } from './icons.js'

// Bovenaan het dashboard: vastgepinde tickets en recent bekeken tickets/klanten.
export default function QuickLists({ pins, recent, tickets, clients, onOpenTicket, onOpenClient, onUnpin }) {
  const pinned = pins.map(id => tickets.find(t => t.id === id)).filter(Boolean)
  const recentItems = recent
    .map(r => (r.kind === 'ticket'
      ? (t => t && { ...r, label: `#${t.id} ${t.title}`, hint: t.status })(tickets.find(t => t.id === r.id))
      : (c => c && { ...r, label: c.name, hint: 'Klant' })(clients.find(c => c.id === r.id))))
    .filter(Boolean)
  if (!pinned.length && !recentItems.length) return null

  return (
    <div className="grid md:grid-cols-2 gap-4 mb-6">
      <section className="bg-white rounded-xl shadow p-4" aria-label="Vastgepind">
        <h3 className="font-semibold mb-2 flex items-center gap-1.5"><Star size={14} className="text-amber-500" fill="currentColor" aria-hidden="true" /> Vastgepind ({pinned.length})</h3>
        {pinned.length === 0 && <p className="text-sm text-slate-500">Klik op de ster bij een ticket om het hier vast te zetten.</p>}
        <ul className="space-y-1">
          {pinned.map(t => (
            <li key={t.id} className="flex items-center gap-2 text-sm">
              <button type="button" onClick={() => onOpenTicket(t.id)} className="flex-1 text-left truncate hover:underline cursor-pointer">
                <span className="text-slate-500">#{t.id}</span> {t.title}
              </button>
              <span className="text-xs text-slate-500 shrink-0">{t.status}</span>
              <button type="button" aria-label={`Ticket ${t.id} losmaken`} onClick={() => onUnpin(t.id)} className="text-amber-500 cursor-pointer"><Star size={14} fill="currentColor" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      </section>
      <section className="bg-white rounded-xl shadow p-4" aria-label="Recent bekeken">
        <h3 className="font-semibold mb-2">Recent bekeken</h3>
        {recentItems.length === 0 && <p className="text-sm text-slate-500">Nog niets bekeken.</p>}
        <ul className="space-y-1">
          {recentItems.map(r => (
            <li key={`${r.kind}-${r.id}`} className="flex items-center gap-2 text-sm">
              <button type="button" onClick={() => (r.kind === 'ticket' ? onOpenTicket(r.id) : onOpenClient(r.id))} className="flex-1 text-left truncate hover:underline cursor-pointer">
                {r.kind === 'klant' && <Building2 size={13} aria-hidden="true" className="inline align-[-2px] mr-1 text-slate-500" />}{r.label}
              </button>
              <span className="text-xs text-slate-500 shrink-0">{r.hint}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
