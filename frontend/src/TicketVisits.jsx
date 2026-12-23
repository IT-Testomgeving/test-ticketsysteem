import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from './auth.js'
import VisitForm from './VisitForm.jsx'
import { saveVisit, deleteVisit } from './visitApi.js'
import { localParts, formatDay, formatVisitTime } from './visits.js'

export default function TicketVisits({ ticket, tickets, users, clients, user, nameOf, onChanged }) {
  const [visits, setVisits] = useState([])
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState(null)

  const load = useCallback(async () => {
    const response = await apiFetch(`/api/visits?ticket_id=${ticket.id}`)
    if (response.ok) setVisits(await response.json())
  }, [ticket.id])
  useEffect(() => { load() }, [load])

  async function save(body) {
    const result = await saveVisit(editing === 'new' ? null : editing.id, body)
    if (result.error) return result
    setMessage(result.warning ? { kind: 'warn', text: result.warning } : null)
    setEditing(null)
    load()
    onChanged()
    return null
  }

  async function remove(v) {
    if (!window.confirm('Dit bezoek verwijderen?')) return
    await deleteVisit(v.id)
    setEditing(null)
    load()
    onChanged()
  }

  const now = Date.now()
  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Bezoeken">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="text-[15px] font-semibold">Bezoeken ({visits.length})</h3>
        {!editing && <button type="button" onClick={() => setEditing('new')} className="border rounded-md px-2.5 py-1 text-sm font-semibold cursor-pointer">Bezoek plannen</button>}
      </div>
      {message && <p role="status" className="p-2 rounded text-sm mb-2 bg-amber-100 text-amber-900">{message.text}</p>}
      {editing && (
        <div className="mb-3">
          <VisitForm
            visit={editing === 'new' ? null : editing}
            ticketId={ticket.id}
            tickets={tickets.some(t => t.id === ticket.id) ? tickets : [...tickets, ticket]}
            users={users}
            clients={clients}
            currentUserId={ticket.assigned_to || user?.id}
            onSubmit={save}
            onCancel={() => setEditing(null)}
            onDelete={editing === 'new' ? null : () => remove(editing)}
          />
        </div>
      )}
      {visits.length === 0 && !editing && <p className="text-sm text-slate-500">Nog geen bezoek gepland.</p>}
      <ul className="divide-y border rounded-lg empty:hidden">
        {visits.map(v => (
          <li key={v.id} className={`p-2 flex items-center justify-between gap-3 text-sm ${Date.parse(v.ends_at) < now ? 'text-slate-500' : ''}`}>
            <span>
              <b>{formatDay(localParts(v.starts_at).date)} {formatVisitTime(v)}</b> · {nameOf(v.user_id)}
              {v.location && <span className="block text-xs">{v.location}</span>}
            </span>
            <button type="button" onClick={() => setEditing(v)} className="border rounded-md px-2.5 py-1 cursor-pointer">Wijzigen</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
