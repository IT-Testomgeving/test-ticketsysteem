import { useEffect, useRef, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { Tag, X } from './icons.js'

export function LabelChip({ label, onRemove }) {
  return (
    <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-1.5 py-px text-[11px] leading-4 text-slate-700">
      {label}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Label ${label} verwijderen`} className="inline-tap -my-2 -mr-1.5 p-2 text-slate-400 hover:text-slate-800 cursor-pointer">
          <X size={12} aria-hidden="true" />
        </button>
      )}
    </span>
  )
}

// Labels van een ticket bewerken; suggesties komen uit labels die al op andere tickets staan.
export default function TicketLabels({ ticket, allLabels = [], onChanged }) {
  const [labels, setLabels] = useState(ticket.labels || [])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const pending = useRef(0)
  const serverLabels = (ticket.labels || []).join('\u0000')

  // Wijzigingen van elders (verversen, collega) overnemen, maar niet midden in het opslaan.
  useEffect(() => {
    if (!pending.current) setLabels(serverLabels ? serverLabels.split('\u0000') : [])
  }, [serverLabels])

  async function save(next) {
    const previous = labels
    setLabels(next)
    pending.current++
    try {
      const response = await apiFetch(`/api/tickets/${ticket.id}/labels`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ labels: next })
      })
      if (!response.ok) throw new Error(await readError(response, 'Labels opslaan mislukt.'))
      setLabels((await response.json()).labels)
      setError('')
      onChanged?.()
    } catch (err) {
      setLabels(previous)
      setError(err.message)
    } finally {
      pending.current--
    }
  }

  function add(e) {
    e.preventDefault()
    const label = text.trim()
    if (!label) return
    // Bestaand label met andere hoofdletters: gebruik de bestaande schrijfwijze.
    const known = allLabels.find(l => l.toLocaleLowerCase('nl') === label.toLocaleLowerCase('nl'))
    setText('')
    if (labels.some(l => l.toLocaleLowerCase('nl') === label.toLocaleLowerCase('nl'))) return
    save([...labels, known || label])
  }

  const suggestions = allLabels.filter(l => !labels.some(x => x.toLocaleLowerCase('nl') === l.toLocaleLowerCase('nl')))
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      <Tag size={14} className="text-slate-400" aria-hidden="true" />
      {labels.map(l => <LabelChip key={l} label={l} onRemove={() => save(labels.filter(x => x !== l))} />)}
      <form onSubmit={add} className="inline-flex">
        <input list={`labels-${ticket.id}`} aria-label="Label toevoegen" placeholder={labels.length ? 'Label…' : 'Label toevoegen…'} maxLength={30}
          value={text} onChange={e => setText(e.target.value)} className="border rounded-md px-2 py-0.5 text-sm w-36" />
        <datalist id={`labels-${ticket.id}`}>{suggestions.map(l => <option key={l} value={l} />)}</datalist>
      </form>
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </div>
  )
}
