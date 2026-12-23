import { useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { parseDuration, formatMinutes, isoDate } from './time.js'

export default function TimeEntries({ ticketId, entries, user, nameOf, onChanged }) {
  const [date, setDate] = useState(() => isoDate(new Date()))
  const [duration, setDuration] = useState('')
  const [description, setDescription] = useState('')
  const [billable, setBillable] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const total = entries.reduce((sum, e) => sum + e.minutes, 0)
  const billableTotal = entries.filter(e => e.billable).reduce((sum, e) => sum + e.minutes, 0)
  const parsed = parseDuration(duration)

  async function add(e) {
    e.preventDefault()
    if (!parsed) return setError('Vul een tijd in, bijvoorbeeld 30, 1:15 of 1,5u.')
    setBusy(true)
    setError('')
    try {
      const response = await apiFetch(`/api/tickets/${ticketId}/time`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ work_date: date, minutes: parsed, description, billable })
      })
      if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
      setDuration('')
      setDescription('')
      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(entry) {
    if (!window.confirm(`${formatMinutes(entry.minutes)} op ${entry.work_date} verwijderen?`)) return
    const response = await apiFetch(`/api/time/${entry.id}`, { method: 'DELETE' })
    if (!response.ok) return setError(await readError(response, 'Verwijderen mislukt.'))
    onChanged()
  }

  async function toggleBillable(entry) {
    const response = await apiFetch(`/api/time/${entry.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ billable: !entry.billable })
    })
    if (!response.ok) return setError(await readError(response, 'Wijzigen mislukt.'))
    onChanged()
  }

  const canEdit = entry => !entry.invoiced_at && (user.role === 'beheerder' || entry.user_id === user.id)

  return (
    <section className="bg-white rounded-xl shadow p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h3 className="text-[15px] font-semibold">Bestede tijd</h3>
        <span className="text-sm text-slate-600">
          Totaal <b>{formatMinutes(total)}</b>{total !== billableTotal && <>, factureerbaar <b>{formatMinutes(billableTotal)}</b></>}
        </span>
      </div>

      {error && <p role="alert" className="bg-red-100 text-red-800 p-2 rounded text-sm mb-3">{error}</p>}

      {entries.length > 0 && (
        <ul className="divide-y border rounded-lg mb-4 text-sm">
          {entries.map(entry => (
            <li key={entry.id} className="flex flex-wrap items-center gap-3 p-2">
              <span className="font-semibold tabular-nums w-16">{formatMinutes(entry.minutes)}</span>
              <span className="text-slate-500 w-24">{entry.work_date}</span>
              <span className="flex-1 min-w-32">
                {entry.description || <span className="text-slate-400">Geen omschrijving</span>}
                <span className="block text-xs text-slate-500">{nameOf(entry.user_id)}</span>
              </span>
              {canEdit(entry) ? (
                <button type="button" onClick={() => toggleBillable(entry)}
                  className={`text-xs rounded-full px-2 py-0.5 cursor-pointer ${entry.billable ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}
                  title="Klik om te wisselen">
                  {entry.billable ? 'factureerbaar' : 'intern'}
                </button>
              ) : (
                <span className={`text-xs rounded-full px-2 py-0.5 ${entry.billable ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>
                  {entry.invoiced_at ? `gefactureerd${entry.invoice_ref ? ` (${entry.invoice_ref})` : ''}` : entry.billable ? 'factureerbaar' : 'intern'}
                </span>
              )}
              {canEdit(entry) && (
                <button type="button" onClick={() => remove(entry)} aria-label={`Urenregel ${entry.work_date} verwijderen`}
                  className="text-red-700 px-2 rounded hover:bg-red-50 cursor-pointer">×</button>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="grid sm:grid-cols-6 gap-2 items-start">
        <label className="sm:col-span-1">
          <span className="sr-only">Tijd</span>
          <input
            className="w-full border rounded-md px-2.5 py-1.5"
            aria-label="Tijd"
            placeholder="1:30"
            value={duration}
            onChange={e => setDuration(e.target.value)}
          />
          {duration && (
            <span className={`text-xs ${parsed ? 'text-slate-500' : 'text-red-700'}`}>
              {parsed ? `= ${formatMinutes(parsed)}` : 'onleesbaar'}
            </span>
          )}
        </label>
        <input type="date" className="sm:col-span-2 border rounded-md px-2.5 py-1.5" aria-label="Datum" value={date} onChange={e => setDate(e.target.value)} required />
        <input className="sm:col-span-3 border rounded-md px-2.5 py-1.5" aria-label="Wat heb je gedaan?" placeholder="Wat heb je gedaan?" maxLength={500}
          value={description} onChange={e => setDescription(e.target.value)} />
        <div className="sm:col-span-6 flex flex-wrap items-center gap-2">
          {[15, 30, 60].map(m => (
            <button key={m} type="button" onClick={() => setDuration(String(m))} className="border rounded-full px-3 py-0.5 text-sm cursor-pointer">
              {formatMinutes(m)}
            </button>
          ))}
          <label className="flex items-center gap-2 text-sm ml-2 cursor-pointer">
            <input type="checkbox" checked={billable} onChange={e => setBillable(e.target.checked)} />
            Factureerbaar
          </label>
          <button disabled={busy} className="ml-auto bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer">
            Tijd toevoegen
          </button>
        </div>
      </form>
    </section>
  )
}
