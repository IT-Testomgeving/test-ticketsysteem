import { useState } from 'react'
import { Users } from './icons.js'

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Knoppen met opgeslagen weergaven boven de ticketlijst, plus "Huidige filters opslaan".
export default function SavedViews({ views, current, isAdmin, onApply, onSave, onDelete }) {
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [shared, setShared] = useState(false)
  const [error, setError] = useState('')
  const comparable = c => ({ status: c.status, search: c.search, sort: c.sort, filters: c.filters, layout: c.layout })
  const activeId = views.find(v => same(comparable({ layout: current.layout, ...v.config }), comparable(current)))?.id

  async function submit(e) {
    e.preventDefault()
    const message = await onSave(name, shared)
    if (message) return setError(message)
    setSaving(false); setName(''); setShared(false); setError('')
  }

  return (
    <div className="mb-4" role="region" aria-label="Opgeslagen weergaven">
      <div className="flex flex-wrap items-center gap-2">
        {views.map(v => (
          <span key={v.id} className={`inline-flex items-center rounded-full border text-sm ${activeId === v.id ? 'bg-blue-600 text-white border-[#101D35]' : ''}`}>
            <button type="button" onClick={() => onApply(v)} className="pl-3 pr-2 py-1 cursor-pointer" title={v.shared ? 'Gedeeld met het team' : 'Alleen voor jou'}>
              {v.shared && <Users size={13} className="inline align-[-2px] mr-1" aria-hidden="true" />}{v.name}{v.shared && <span className="sr-only"> (gedeeld)</span>}
            </button>
            {(v.shared ? isAdmin : v.mine) && (
              <button type="button" aria-label={`Weergave ${v.name} verwijderen`} onClick={() => window.confirm(`Weergave "${v.name}" verwijderen?`) && onDelete(v)}
                className="pr-2 pl-1 opacity-60 hover:opacity-100 cursor-pointer">×</button>
            )}
          </span>
        ))}
        {!saving && (
          <button type="button" onClick={() => setSaving(true)} className="text-sm text-blue-700 underline cursor-pointer">
            + Huidige filters opslaan
          </button>
        )}
      </div>
      {saving && (
        <form onSubmit={submit} className="flex flex-wrap items-center gap-2 mt-2 text-sm">
          <input autoFocus className="border rounded-md px-2.5 py-1.5" aria-label="Naam weergave" placeholder="Naam, bijv. Kritiek van mij" maxLength={60} required value={name} onChange={e => setName(e.target.value)} />
          {isAdmin && (
            <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={shared} onChange={e => setShared(e.target.checked)} /> Delen met het team</label>
          )}
          <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">Opslaan</button>
          <button type="button" onClick={() => { setSaving(false); setError('') }} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
          {error && <span role="alert" className="text-red-700">{error}</span>}
        </form>
      )}
    </div>
  )
}
