import { SkeletonLines } from './Skeleton.jsx'
import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { KIND_LABELS, daysBadge, dmy } from './expiry.js'

export default function ExpiringPage({ onOpenClient }) {
  const [days, setDays] = useState(30)
  const [kind, setKind] = useState('')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiFetch(`/api/expiring?days=${days}`)
      .then(async r => {
        if (!r.ok) throw new Error(await readError(r, 'Ophalen mislukt.'))
        const data = await r.json()
        if (!cancelled) { setItems(data.items); setError('') }
      })
      .catch(err => { if (!cancelled) setError(err.message) })
    return () => { cancelled = true }
  }, [days])

  const visible = (items || []).filter(i => !kind || i.kind === kind)

  return (
    <section className="bg-white rounded-xl shadow p-4">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold">Verloopt binnenkort ({visible.length})</h3>
          <p className="text-sm text-slate-500">Licenties, domeinen, SSL-certificaten en garantie van actieve klanten, inclusief wat al verlopen is.</p>
        </div>
        <div className="flex gap-2">
          <select aria-label="Soort" className="border rounded-md px-2.5 py-1.5 text-sm" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">Alles</option>
            {Object.entries(KIND_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <select aria-label="Vooruitkijken" className="border rounded-md px-2.5 py-1.5 text-sm" value={days} onChange={e => setDays(Number(e.target.value))}>
            <option value={30}>30 dagen vooruit</option>
            <option value={60}>60 dagen vooruit</option>
            <option value={90}>90 dagen vooruit</option>
            <option value={365}>1 jaar vooruit</option>
          </select>
        </div>
      </div>
      {error && <p role="alert" className="text-red-700 text-sm mb-3">{error}</p>}
      {items === null && !error && <SkeletonLines rows={3} label="Laden" />}
      {items !== null && visible.length === 0 && <p className="text-slate-500">Niets dat binnen {days} dagen verloopt.</p>}
      {visible.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b"><th className="py-2 pr-3">Soort</th><th className="pr-3">Wat</th><th className="pr-3">Klant</th><th className="pr-3">Datum</th><th>Status</th></tr></thead>
            <tbody>
              {visible.map(i => {
                const badge = daysBadge(i.days_left, i.error)
                return (
                  <tr key={`${i.kind}-${i.id}`} className="border-b last:border-0">
                    <td className="py-2 pr-3">{KIND_LABELS[i.kind]}</td>
                    <td className="pr-3 font-semibold">
                      {i.label}
                      {i.auto_renew && <span className="ml-2 text-xs font-normal text-slate-500">verlengt automatisch</span>}
                      {i.error && <div className="text-xs font-normal text-red-700">{i.error}</div>}
                    </td>
                    <td className="pr-3">
                      {i.client_id ? (
                        <button type="button" onClick={() => onOpenClient(i.client_id)} className="text-blue-700 hover:underline cursor-pointer">{i.client_name}</button>
                      ) : '–'}
                    </td>
                    <td className="pr-3 whitespace-nowrap">{dmy(i.expires_on)}</td>
                    <td>{badge && <span className={`text-xs font-semibold rounded-full px-2 py-0.5 whitespace-nowrap ${badge.tone}`}>{badge.text}</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
