import { useState } from 'react'
import { localParts, toIso, todayLocal } from './visits.js'
import { CLOSED_STATUSES } from './sla.js'

// Formulier om een bezoek te plannen of te verplaatsen.
export default function VisitForm({ visit, ticketId, tickets, users, clients, currentUserId, onSubmit, onCancel, onDelete }) {
  const start = visit ? localParts(visit.starts_at) : { date: todayLocal(), time: '09:00' }
  const end = visit ? localParts(visit.ends_at) : { time: '10:00' }
  const initialTicket = visit?.ticket_id ?? ticketId ?? ''
  const addressFor = id => {
    const t = tickets.find(x => x.id === Number(id))
    return clients.find(c => c.id === t?.client_id)?.address || ''
  }
  const [form, setForm] = useState({
    ticket_id: initialTicket ? String(initialTicket) : '',
    user_id: visit?.user_id || currentUserId || '',
    date: start.date,
    from: start.time,
    to: end.time,
    location: visit ? visit.location || '' : addressFor(initialTicket),
    notes: visit?.notes || ''
  })
  const [error, setError] = useState('')
  const set = key => e => setForm({ ...form, [key]: e.target.value })
  const openTickets = tickets.filter(t => !CLOSED_STATUSES.includes(t.status) || t.id === Number(form.ticket_id))

  async function submit(e) {
    e.preventDefault()
    if (form.to <= form.from) return setError('Het einde moet na het begin liggen.')
    setError('')
    const body = {
      ticket_id: Number(form.ticket_id),
      user_id: form.user_id,
      starts_at: toIso(form.date, form.from),
      ends_at: toIso(form.date, form.to),
      location: form.location,
      notes: form.notes
    }
    const result = await onSubmit(body)
    if (result?.error) setError(result.error)
  }

  return (
    <form onSubmit={submit} className="grid sm:grid-cols-2 gap-2 border rounded-md px-3 py-2 bg-slate-50" aria-label="Bezoek">
      {!ticketId && (
        <label className="text-sm sm:col-span-2">Ticket *
          <select className="w-full border rounded-md px-2.5 py-1.5 mt-1" aria-label="Ticket voor bezoek" required value={form.ticket_id}
            onChange={e => setForm({ ...form, ticket_id: e.target.value, location: form.location || addressFor(e.target.value) })}>
            <option value="">Kies een ticket...</option>
            {openTickets.map(t => (
              <option key={t.id} value={t.id}>#{t.id} {t.title}{t.client_id ? ` – ${clients.find(c => c.id === t.client_id)?.name || ''}` : ''}</option>
            ))}
          </select>
        </label>
      )}
      <label className="text-sm">Collega *
        <select className="w-full border rounded-md px-2.5 py-1.5 mt-1" aria-label="Collega" required value={form.user_id} onChange={set('user_id')}>
          <option value="">Kies...</option>
          {users.filter(u => u.active !== false).map(u => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
        </select>
      </label>
      <label className="text-sm">Datum *
        <input type="date" className="w-full border rounded-md px-2.5 py-1.5 mt-1" aria-label="Datum bezoek" required value={form.date} onChange={set('date')} />
      </label>
      <label className="text-sm">Van *
        <input type="time" className="w-full border rounded-md px-2.5 py-1.5 mt-1" aria-label="Van" required value={form.from} onChange={set('from')} />
      </label>
      <label className="text-sm">Tot *
        <input type="time" className="w-full border rounded-md px-2.5 py-1.5 mt-1" aria-label="Tot" required value={form.to} onChange={set('to')} />
      </label>
      <label className="text-sm sm:col-span-2">Locatie
        <input className="w-full border rounded-md px-2.5 py-1.5 mt-1" aria-label="Locatie" maxLength={300} value={form.location} onChange={set('location')} />
      </label>
      <label className="text-sm sm:col-span-2">Notitie
        <textarea className="w-full border rounded-md px-2.5 py-1.5 mt-1" aria-label="Notitie bezoek" rows={2} maxLength={2000} value={form.notes} onChange={set('notes')} />
      </label>
      {error && <p role="alert" className="sm:col-span-2 text-sm text-red-700">{error}</p>}
      <div className="sm:col-span-2 flex flex-wrap gap-2">
        <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">{visit ? 'Opslaan' : 'Bezoek plannen'}</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
        {visit && onDelete && (
          <button type="button" onClick={onDelete} className="ml-auto text-red-700 rounded-md px-3 py-1.5 hover:bg-red-50 cursor-pointer">Bezoek verwijderen</button>
        )}
      </div>
    </form>
  )
}
