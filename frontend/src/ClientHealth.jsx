import { AlertTriangle } from './icons.js'

const TONE = {
  goed: { dot: 'bg-green-600', text: 'text-green-800', label: 'Goed' },
  aandacht: { dot: 'bg-amber-500', text: 'text-amber-800', label: 'Aandacht' },
  risico: { dot: 'bg-red-600', text: 'text-red-800', label: 'Risico' }
}

export function HealthBadge({ health, showGood = false }) {
  if (!health || (health.status === 'goed' && !showGood)) return null
  const t = TONE[health.status]
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${t.text}`} title={health.reasons.map(r => r.text).join('\n') || 'Geen signalen'}>
      <span className={`w-2 h-2 rounded-full ${t.dot}`} aria-hidden="true" />{t.label}
    </span>
  )
}

export function HealthPanel({ health }) {
  if (!health) return null
  const t = TONE[health.status]
  return (
    <div className="border rounded-md px-3 py-2.5 text-sm" aria-label="Klantgezondheid" role="group">
      <div className="flex items-center gap-2 font-medium">
        <span className={`w-2.5 h-2.5 rounded-full ${t.dot}`} aria-hidden="true" />
        Klantgezondheid: <span className={t.text}>{t.label}</span>
      </div>
      {health.reasons.length > 0 ? (
        <ul className="mt-1.5 space-y-0.5">
          {health.reasons.map(r => (
            <li key={r.kind + r.text} className="flex items-start gap-2">
              <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${TONE[r.level].dot}`} aria-hidden="true" />{r.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-slate-500 mt-1">Geen signalen: niet veel tickets, geen ontevreden beoordelingen, contract en strippen in orde.</p>
      )}
    </div>
  )
}

// Dashboard: klanten met risico of aandacht.
export function AttentionList({ clients, health, onOpen }) {
  const rank = { risico: 0, aandacht: 1 }
  const list = health.filter(h => h.status !== 'goed')
    .map(h => ({ ...h, client: clients.find(c => c.id === h.client_id) }))
    .filter(h => h.client)
    .sort((a, b) => rank[a.status] - rank[b.status] || b.reasons.length - a.reasons.length || a.client.name.localeCompare(b.client.name, 'nl'))
  if (!list.length) return null
  return (
    <section className="bg-white rounded-xl shadow p-4 mb-5" aria-label="Klanten die aandacht nodig hebben">
      <h3 className="text-[15px] font-semibold mb-2 flex items-center gap-2">
        <AlertTriangle size={15} className="text-amber-600" aria-hidden="true" /> Klanten die aandacht nodig hebben ({list.length})
      </h3>
      <ul className="divide-y">
        {list.slice(0, 6).map(h => (
          <li key={h.client_id} className="py-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
            <button type="button" onClick={() => onOpen(h.client_id)} className="font-medium hover:underline cursor-pointer">{h.client.name}</button>
            <HealthBadge health={h} />
            <span className="text-slate-600">{h.reasons.map(r => r.text).join(' · ')}</span>
          </li>
        ))}
      </ul>
      {list.length > 6 && <p className="text-xs text-slate-500 mt-1">en nog {list.length - 6} andere klanten.</p>}
    </section>
  )
}
