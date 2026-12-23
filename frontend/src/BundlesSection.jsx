import { useState } from 'react'
import { todayISO, formatMinutes, euro } from './contracts.js'

const dmy = iso => iso.split('-').reverse().join('-')

// Saldo als tekst; negatief = tekort.
function balanceText(balance) {
  return balance < 0 ? `Tekort: ${formatMinutes(-balance)}` : `Saldo: ${formatMinutes(balance)}`
}

export function BalanceBadge({ bundle, className = '' }) {
  if (!bundle) return null
  const tone = bundle.balance < 0 ? 'bg-red-100 text-red-800' : bundle.balance < 60 ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-800'
  return <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${tone} ${className}`}>Strippenkaart · {balanceText(bundle.balance)}</span>
}

export default function BundlesSection({ client, isAdmin, request }) {
  const [form, setForm] = useState({ hours: '', purchase_date: todayISO(), price: '', notes: '' })
  const [open, setOpen] = useState(false)
  const bundle = client.bundle

  async function add(e) {
    e.preventDefault()
    const hours = form.hours.trim()
    if (await request(`/api/clients/${client.id}/bundles`, 'POST', form, `${hours} uur toegevoegd aan de strippenkaart.`)) {
      setForm({ hours: '', purchase_date: todayISO(), price: '', notes: '' })
      setOpen(false)
    }
  }

  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Strippenkaart">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold">Strippenkaart</h3>
        {isAdmin && !open && (
          <button type="button" onClick={() => setOpen(true)} className="border rounded-md px-2.5 py-1 text-sm font-semibold cursor-pointer">Uren bijkopen</button>
        )}
      </div>

      {bundle ? (
        <div className="grid grid-cols-3 gap-3 text-center mb-3">
          <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Gekocht</div><div className="font-bold">{formatMinutes(bundle.purchased)}</div></div>
          <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Verbruikt sinds {dmy(bundle.since)}</div><div className="font-bold">{formatMinutes(bundle.used)}</div></div>
          <div className={`rounded-md px-3 py-2 ${bundle.balance < 0 ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-900'}`}>
            <div className="text-xs">{bundle.balance < 0 ? 'Tekort' : 'Saldo'}</div>
            <div className="font-bold text-lg">{formatMinutes(Math.abs(bundle.balance))}</div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-500 mb-3">
          Geen strippenkaart. {isAdmin ? 'Koop uren bij om er een te starten.' : 'Alleen beheerders kunnen uren bijkopen.'}
        </p>
      )}
      {bundle && <p className="text-xs text-slate-500 mb-3">Alleen factureerbare uren op tickets van deze klant tellen mee. Het saldo mag negatief worden.</p>}

      {open && (
        <form onSubmit={add} className="grid sm:grid-cols-4 gap-2 mb-3 border rounded-md px-3 py-2 bg-slate-50">
          <input className="border rounded-md px-2.5 py-1.5" aria-label="Aantal uren" placeholder="Uren *" inputMode="decimal" required value={form.hours} onChange={e => setForm({ ...form, hours: e.target.value })} />
          <input className="border rounded-md px-2.5 py-1.5" aria-label="Aankoopdatum" type="date" required value={form.purchase_date} onChange={e => setForm({ ...form, purchase_date: e.target.value })} />
          <input className="border rounded-md px-2.5 py-1.5" aria-label="Prijs" placeholder="Prijs (€)" inputMode="decimal" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
          <input className="border rounded-md px-2.5 py-1.5" aria-label="Notitie bundel" placeholder="Notitie" maxLength={500} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
          <div className="sm:col-span-4 flex gap-2">
            <button className="bg-blue-600 text-white rounded-md px-2.5 py-1 font-semibold cursor-pointer">Toevoegen</button>
            <button type="button" onClick={() => setOpen(false)} className="border rounded-md px-2.5 py-1 cursor-pointer">Annuleren</button>
          </div>
        </form>
      )}

      {bundle?.bundles.length > 0 && (
        <ul className="divide-y border rounded-lg text-sm">
          {bundle.bundles.map(b => (
            <li key={b.id} className="p-2 flex items-center justify-between gap-3">
              <span>
                <b>{formatMinutes(b.minutes)}</b> op {dmy(b.purchase_date)}
                {b.price !== null && <span className="text-slate-600"> · {euro(b.price)}</span>}
                {b.notes && <span className="text-slate-600"> · {b.notes}</span>}
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => window.confirm(`Bundel van ${formatMinutes(b.minutes)} (${dmy(b.purchase_date)}) verwijderen?`) &&
                    request(`/api/bundles/${b.id}`, 'DELETE', null, 'Bundel verwijderd.')}
                  className="text-red-700 rounded px-2 py-1 hover:bg-red-50 cursor-pointer"
                >Verwijderen</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
