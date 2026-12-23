import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { Play, Square } from './icons.js'

const pad = n => String(n).padStart(2, '0')
function elapsed(startedAt, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000))
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}

// Start/stop-timer voor dit ticket. Eén timer per persoon (ook als je de browser sluit).
export default function TicketTimer({ ticketId, timer, onChanged }) {
  const [now, setNow] = useState(Date.now())
  const [stopping, setStopping] = useState(false)
  const [description, setDescription] = useState('')
  const [billable, setBillable] = useState(true)
  const [error, setError] = useState('')
  const running = timer?.ticket_id === ticketId
  const elsewhere = timer && !running

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [running])

  async function call(url, method, body) {
    setError('')
    const response = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    if (!response.ok) { setError(await readError(response, 'Timer bijwerken mislukt.')); return null }
    const data = await response.json()
    onChanged(data)
    return data
  }

  async function stop(e) {
    e.preventDefault()
    if (await call('/api/timer/stop', 'POST', { description, billable })) {
      setStopping(false); setDescription(''); setBillable(true)
    }
  }

  return (
    <div className="rounded-lg border p-3 mb-3 bg-slate-50" role="region" aria-label="Timer">
      <div className="flex flex-wrap items-center gap-3">
        {running ? (
          <>
            <span className="font-mono text-[15px] font-semibold" aria-label="Verstreken tijd">{elapsed(timer.started_at, now)}</span>
            {!stopping && <button type="button" onClick={() => setStopping(true)} className="inline-flex items-center gap-1.5 bg-red-600 text-white rounded-md px-3 py-1.5 font-medium cursor-pointer"><Square size={13} fill="currentColor" aria-hidden="true" />Stoppen en boeken</button>}
            <button type="button" onClick={() => window.confirm('Timer weggooien zonder te boeken?') && call('/api/timer', 'DELETE')} className="text-sm text-slate-500 underline cursor-pointer">Weggooien</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => call('/api/timer', 'POST', { ticket_id: ticketId })} className="inline-flex items-center gap-1.5 bg-green-700 text-white rounded-md px-3 py-1.5 font-medium cursor-pointer"><Play size={13} fill="currentColor" aria-hidden="true" />Timer starten</button>
            {elsewhere && <span className="text-sm text-slate-600">Je timer loopt nu op #{timer.ticket_id}; die wordt gestopt en geboekt.</span>}
          </>
        )}
      </div>
      {running && stopping && (
        <form onSubmit={stop} className="flex flex-wrap items-center gap-2 mt-2 text-sm">
          <input autoFocus className="flex-1 min-w-48 border rounded-md px-2.5 py-1.5" aria-label="Wat heb je gedaan?" placeholder="Wat heb je gedaan? (optioneel)" maxLength={500} value={description} onChange={e => setDescription(e.target.value)} />
          <label className="flex items-center gap-1"><input type="checkbox" checked={billable} onChange={e => setBillable(e.target.checked)} /> Factureerbaar</label>
          <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">Boeken</button>
          <button type="button" onClick={() => setStopping(false)} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}
    </div>
  )
}
