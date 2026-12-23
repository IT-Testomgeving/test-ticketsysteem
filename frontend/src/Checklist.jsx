import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { X } from './icons.js'

export default function Checklist({ ticketId, items, nameOf, onChanged }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Direct afvinken op het scherm; de server bevestigt daarna (bij een fout terug).
  const [optimistic, setOptimistic] = useState({})
  useEffect(() => { setOptimistic({}) }, [items])
  const isDone = i => (i.id in optimistic ? optimistic[i.id] : i.done)
  const done = items.filter(isDone).length

  async function call(url, method, body) {
    setError('')
    setBusy(true)
    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      })
      if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
      onChanged()
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add(e) {
    e.preventDefault()
    if (await call(`/api/tickets/${ticketId}/checklist`, 'POST', { text })) setText('')
  }

  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Checklist">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="text-[15px] font-semibold">Checklist</h3>
        {items.length > 0 && <span className="text-sm text-slate-600">{done} van {items.length} klaar</span>}
      </div>
      {items.length > 0 && (
        <div className="h-2 rounded-full bg-slate-100 mb-3 overflow-hidden" aria-hidden="true">
          <div className="h-full bg-green-500 transition-all" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      <ul className="space-y-1 mb-3">
        {items.map(i => (
          <li key={i.id} className="flex items-start gap-2 group">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 cursor-pointer"
              aria-label={i.text}
              checked={isDone(i)}
              onChange={async e => {
                const value = e.target.checked
                setOptimistic(o => ({ ...o, [i.id]: value }))
                if (!(await call(`/api/checklist/${i.id}`, 'PATCH', { done: value }))) {
                  setOptimistic(o => { const next = { ...o }; delete next[i.id]; return next })
                }
              }}
            />
            <span className={`flex-1 ${isDone(i) ? 'line-through text-slate-400' : ''}`}>
              {i.text}
              {isDone(i) && i.done_by && <span className="ml-2 text-xs text-slate-400 no-underline">({nameOf(i.done_by)})</span>}
            </span>
            <button
              type="button"
              aria-label={`Regel "${i.text}" verwijderen`}
              onClick={() => call(`/api/checklist/${i.id}`, 'DELETE')}
              className="text-slate-400 hover:text-red-700 px-1 cursor-pointer opacity-60 group-hover:opacity-100"
            ><X size={14} aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <input className="flex-1 border rounded-md px-2.5 py-1.5" aria-label="Nieuwe checklistregel" placeholder="Stap toevoegen..." maxLength={300} value={text} onChange={e => setText(e.target.value)} />
        <button disabled={busy || !text.trim()} className="border rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer">Toevoegen</button>
      </form>
      {error && <p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}
    </section>
  )
}
