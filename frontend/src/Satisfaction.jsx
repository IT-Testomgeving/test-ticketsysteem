import { useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'
import { ThumbsUp, ThumbsDown } from './icons.js'

export default function Satisfaction({ ticket, nameOf, onChanged }) {
  const [rating, setRating] = useState(null)
  const [comment, setComment] = useState('')
  const [reopen, setReopen] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)

  async function save(value) {
    setBusy(true)
    setError('')
    try {
      const response = await apiFetch(`/api/tickets/${ticket.id}/satisfaction`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value === null ? { rating: null } : { rating: value, comment, reopen: value === 'negatief' && reopen })
      })
      if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
      setRating(null)
      setComment('')
      setEditing(false)
      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const recorded = ticket.satisfaction && !editing

  return (
    <section className="bg-white rounded-xl shadow p-4">
      <h3 className="text-[15px] font-semibold mb-1">Klanttevredenheid</h3>
      {error && <p role="alert" className="bg-red-100 text-red-800 p-2 rounded text-sm my-2">{error}</p>}

      {recorded ? (
        <div className="text-sm">
          <p>
            {ticket.satisfaction === 'positief' ? <ThumbsUp size={15} className="inline text-green-700 align-[-2px]" aria-hidden="true" /> : <ThumbsDown size={15} className="inline text-red-700 align-[-2px]" aria-hidden="true" />}{' '}
            <b>{ticket.satisfaction === 'positief' ? 'Klant is tevreden' : 'Klant is niet tevreden'}</b>
          </p>
          {ticket.satisfaction_comment && <p className="mt-1 whitespace-pre-wrap text-slate-700">“{ticket.satisfaction_comment}”</p>}
          <p className="text-xs text-slate-500 mt-1">
            Vastgelegd door {nameOf(ticket.satisfaction_by)} op {formatDate(ticket.satisfaction_at)}
          </p>
          <div className="flex gap-3 mt-2">
            <button type="button" onClick={() => setEditing(true)} className="text-blue-700 underline cursor-pointer">Wijzigen</button>
            <button type="button" disabled={busy} onClick={() => save(null)} className="text-red-700 underline cursor-pointer">Wissen</button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-500 mb-3">Hoe reageerde de klant op de oplossing?</p>
          <div className="flex gap-2 mb-3" role="radiogroup" aria-label="Tevredenheid">
            {[['positief', 'Tevreden'], ['negatief', 'Niet tevreden']].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={rating === value}
                onClick={() => setRating(value)}
                className={`rounded-lg border px-4 py-2 font-semibold cursor-pointer ${
                  rating === value
                    ? value === 'positief' ? 'bg-green-600 text-white border-green-600' : 'bg-red-600 text-white border-red-600'
                    : 'bg-white'
                }`}
              >
                {value === 'positief' ? <ThumbsUp size={15} className="inline align-[-2px]" aria-hidden="true" /> : <ThumbsDown size={15} className="inline align-[-2px]" aria-hidden="true" />} {label}
              </button>
            ))}
          </div>
          {rating && (
            <div className="space-y-2">
              <textarea
                className="w-full border rounded-md px-2.5 py-1.5 text-sm"
                rows={2}
                maxLength={2000}
                aria-label="Opmerking van de klant"
                placeholder="Wat zei de klant? (optioneel)"
                value={comment}
                onChange={e => setComment(e.target.value)}
              />
              {rating === 'negatief' && (
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={reopen} onChange={e => setReopen(e.target.checked)} />
                  Ticket heropenen
                </label>
              )}
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => save(rating)}
                  className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer">
                  Vastleggen
                </button>
                {editing && <button type="button" onClick={() => setEditing(false)} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
