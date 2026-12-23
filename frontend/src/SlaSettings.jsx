import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'

function formatDay(day) {
  return new Date(day + 'T12:00:00Z').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
}

export default function SlaSettings({ user }) {
  const [data, setData] = useState(null)
  const [day, setDay] = useState('')
  const [label, setLabel] = useState('')
  const [message, setMessage] = useState(null)
  const [showHolidays, setShowHolidays] = useState(false)
  const isAdmin = user?.role === 'beheerder'

  async function load() {
    try {
      const response = await apiFetch('/api/days-off')
      if (!response.ok) throw new Error(await readError(response, 'Ophalen mislukt.'))
      setData(await response.json())
    } catch (err) {
      setMessage({ kind: 'error', text: err.message })
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function add(e) {
    e.preventDefault()
    setMessage(null)
    const response = await apiFetch('/api/days-off', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day, label })
    })
    if (!response.ok) return setMessage({ kind: 'error', text: await readError(response, 'Toevoegen mislukt.') })
    const result = await response.json()
    setMessage({ kind: 'ok', text: `${formatDay(day)} toegevoegd; ${result.recalculated} deadline(s) bijgewerkt.` })
    setDay('')
    setLabel('')
    load()
  }

  async function remove(item) {
    setMessage(null)
    const response = await apiFetch(`/api/days-off?id=${item.id}`, { method: 'DELETE' })
    if (!response.ok) return setMessage({ kind: 'error', text: await readError(response, 'Verwijderen mislukt.') })
    const result = await response.json()
    setMessage({ kind: 'ok', text: `${formatDay(item.day)} verwijderd; ${result.recalculated} deadline(s) bijgewerkt.` })
    load()
  }

  const today = new Date().toISOString().slice(0, 10)

  return (
    <section className="bg-white rounded-xl shadow p-5 h-fit">
      <h3 className="text-base font-semibold mb-1">Deadlines (SLA)</h3>
      <p className="text-sm text-slate-500 mb-4">
        In werktijd: ma-vr 8:30-17:00, zonder feestdagen en vrije dagen.
        Tijdens "Wacht op klant" staat de klok stil.
      </p>
      <dl className="text-sm space-y-2 mb-5">
        <div className="flex justify-between"><dt>Kritiek</dt><dd className="font-semibold">4 werkuren</dd></div>
        <div className="flex justify-between"><dt>Hoog</dt><dd className="font-semibold">1 werkdag</dd></div>
        <div className="flex justify-between"><dt>Normaal</dt><dd className="font-semibold">3 werkdagen</dd></div>
        <div className="flex justify-between"><dt>Laag</dt><dd className="font-semibold">5 werkdagen</dd></div>
      </dl>

      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'}
          className={`p-2 rounded text-sm mb-3 ${message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
          {message.text}
        </p>
      )}

      {data && (
        <>
          <h4 className="font-semibold text-sm mb-2">Extra vrije dagen</h4>
          {data.extra.length ? (
            <ul className="text-sm divide-y border rounded-lg mb-3">
              {data.extra.map(item => (
                <li key={item.id} className={`flex items-center justify-between gap-2 p-2 ${item.day < today ? 'text-slate-400' : ''}`}>
                  <span>{formatDay(item.day)} · {item.label}</span>
                  {isAdmin && (
                    <button type="button" onClick={() => remove(item)} aria-label={`${item.label} verwijderen`}
                      className="text-red-700 px-2 rounded hover:bg-red-50 cursor-pointer">×</button>
                  )}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-500 mb-3">Geen.</p>}

          {isAdmin && (
            <form onSubmit={add} className="flex flex-wrap gap-2 mb-4">
              <input type="date" required aria-label="Datum vrije dag" className="border rounded-md px-2.5 py-1.5 text-sm" value={day} onChange={e => setDay(e.target.value)} />
              <input aria-label="Omschrijving vrije dag" placeholder="Bijv. brugdag" maxLength={80} className="border rounded-md px-2.5 py-1.5 text-sm flex-1 min-w-24"
                value={label} onChange={e => setLabel(e.target.value)} />
              <button className="bg-blue-600 text-white rounded-lg px-3 text-sm font-semibold cursor-pointer">Toevoegen</button>
            </form>
          )}

          <button type="button" onClick={() => setShowHolidays(v => !v)} className="text-sm text-blue-700 underline cursor-pointer">
            {showHolidays ? 'Feestdagen verbergen' : `Feestdagen tonen (${data.holidays.length})`}
          </button>
          {showHolidays && (
            <ul className="text-sm mt-2 space-y-1">
              {data.holidays.map(h => (
                <li key={h.day} className={h.day < today ? 'text-slate-400' : ''}>{formatDay(h.day)} · {h.label}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
