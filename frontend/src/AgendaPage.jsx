import { useCallback, useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import VisitForm from './VisitForm.jsx'
import { saveVisit, deleteVisit } from './visitApi.js'
import { addDays, weekStart, todayLocal, localParts, formatDay, formatVisitTime, weekNumber, toIso } from './visits.js'
import { ChevronRight, ChevronLeft } from './icons.js'

function CalendarLink() {
  const [status, setStatus] = useState(null)
  const [link, setLink] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const response = await apiFetch('/api/calendar/token')
    if (response.ok) setStatus(await response.json())
  }, [])
  useEffect(() => { load() }, [load])

  async function create() {
    if (status?.active && !window.confirm('Een nieuwe link maken? De oude link werkt dan niet meer.')) return
    setError('')
    const response = await apiFetch('/api/calendar/token', { method: 'POST' })
    if (!response.ok) return setError(await readError(response, 'Link maken mislukt.'))
    setLink(await response.json())
    load()
  }

  async function revoke() {
    if (!window.confirm('Agendalink uitzetten? Outlook toont je bezoeken dan niet meer.')) return
    await apiFetch('/api/calendar/token', { method: 'DELETE' })
    setLink(null)
    load()
  }

  if (status && !status.available) return null
  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Agenda in Outlook">
      <h3 className="text-[15px] font-semibold mb-1">Jouw bezoeken in Outlook</h3>
      <p className="text-sm text-slate-600 mb-3">
        Maak een persoonlijke link en voeg die in Outlook toe via <b>Agenda toevoegen → Abonneren vanaf internet</b>.
        Outlook ververst de agenda zelf (meestal binnen een paar uur). Iedereen met de link kan je bezoeken zien: deel hem niet.
      </p>
      {link && (
        <div className="rounded-lg bg-green-50 border border-green-200 p-3 mb-3 text-sm">
          <p className="font-semibold mb-1">Je nieuwe link (wordt maar één keer getoond):</p>
          <div className="flex gap-2">
            <input readOnly aria-label="Agendalink" className="flex-1 border rounded p-2 font-mono text-xs" value={link.url} onFocus={e => e.target.select()} />
            <button type="button" onClick={() => navigator.clipboard?.writeText(link.url)} className="border rounded-md px-2.5 py-1 bg-white cursor-pointer">Kopiëren</button>
          </div>
          <a className="text-blue-700 underline mt-2 inline-block" href={link.webcal}>Direct openen in je agenda-app</a>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {status?.active && !link && <span className="text-slate-600">Je hebt een actieve link.</span>}
        <button type="button" onClick={create} className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">
          {status?.active ? 'Nieuwe link maken' : 'Link maken'}
        </button>
        {status?.active && <button type="button" onClick={revoke} className="border rounded-md px-3 py-1.5 cursor-pointer">Link uitzetten</button>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}
    </section>
  )
}

export default function AgendaPage({ user, users, tickets, clients, onOpenTicket, onChanged }) {
  const [monday, setMonday] = useState(() => weekStart(todayLocal()))
  const [who, setWho] = useState(user?.id || '')
  const [visits, setVisits] = useState([])
  const [absences, setAbsences] = useState([])
  const [editing, setEditing] = useState(null) // null | 'new' | visit
  const [message, setMessage] = useState(null)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const today = todayLocal()

  const load = useCallback(async () => {
    const params = new URLSearchParams({ from: toIso(monday, '00:00'), to: toIso(addDays(monday, 7), '00:00') })
    if (who) params.set('user_id', who)
    const response = await apiFetch(`/api/visits?${params}`)
    if (response.ok) setVisits(await response.json())
    // Afwezigheid van collega's in deze week (lukt stil niet als SQL 28 nog ontbreekt)
    const absenceResponse = await apiFetch(`/api/absences?from=${monday}&to=${addDays(monday, 6)}`).catch(() => null)
    if (absenceResponse?.ok) setAbsences(await absenceResponse.json())
  }, [monday, who])
  useEffect(() => { load() }, [load])

  async function save(body) {
    const result = await saveVisit(editing === 'new' ? null : editing.id, body)
    if (result.error) return result
    setMessage({ kind: result.warning ? 'warn' : 'ok', text: result.warning || (editing === 'new' ? 'Bezoek gepland.' : 'Bezoek bijgewerkt.') })
    setEditing(null)
    const d = localParts(result.visit.starts_at).date
    if (d < monday || d >= addDays(monday, 7)) setMonday(weekStart(d))
    load()
    onChanged?.()
    return null
  }

  async function remove(v) {
    if (!window.confirm('Dit bezoek verwijderen?')) return
    const result = await deleteVisit(v.id)
    if (result.error) return setMessage({ kind: 'error', text: result.error })
    setMessage({ kind: 'ok', text: 'Bezoek verwijderd.' })
    setEditing(null)
    load()
  }

  const nameOf = id => users.find(u => u.id === id)?.full_name || 'Onbekend'
  const tone = { ok: 'bg-green-100 text-green-800', warn: 'bg-amber-100 text-amber-900', error: 'bg-red-100 text-red-800' }

  return (
    <div className="space-y-6">
      <section className="bg-white rounded-xl shadow p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Vorige week" onClick={() => setMonday(addDays(monday, -7))} className="border rounded-md px-2 py-1.5 cursor-pointer"><ChevronLeft size={16} aria-hidden="true" /></button>
            <button type="button" onClick={() => setMonday(weekStart(today))} className="border rounded-md px-3 py-1.5 text-sm cursor-pointer">Deze week</button>
            <button type="button" aria-label="Volgende week" onClick={() => setMonday(addDays(monday, 7))} className="border rounded-md px-2 py-1.5 cursor-pointer"><ChevronRight size={16} aria-hidden="true" /></button>
            <h3 className="text-[15px] font-semibold ml-2">Week {weekNumber(monday)} <span className="font-normal text-slate-500 text-sm">{formatDay(monday)} – {formatDay(addDays(monday, 6))}</span></h3>
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="Agenda van" className="border rounded-md px-2.5 py-1.5 text-sm" value={who} onChange={e => setWho(e.target.value)}>
              <option value="">Iedereen</option>
              {users.filter(u => u.active !== false).map(u => <option key={u.id} value={u.id}>{u.id === user?.id ? 'Mijn agenda' : u.full_name || u.email}</option>)}
            </select>
            <button type="button" onClick={() => setEditing('new')} className="bg-blue-600 text-white rounded-md px-3 py-1.5 text-sm font-bold cursor-pointer">Bezoek plannen</button>
          </div>
        </div>

        {message && <p role={message.kind === 'error' ? 'alert' : 'status'} className={`p-3 rounded text-sm mb-3 ${tone[message.kind]}`}>{message.text}</p>}

        {editing && (
          <div className="mb-4">
            <VisitForm
              key={editing === 'new' ? 'new' : editing.id}
              visit={editing === 'new' ? null : editing}
              tickets={tickets}
              users={users}
              clients={clients}
              currentUserId={who || user?.id}
              onSubmit={save}
              onCancel={() => setEditing(null)}
              onDelete={editing === 'new' ? null : () => remove(editing)}
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
          {days.map((d, i) => {
            const list = visits.filter(v => localParts(v.starts_at).date === d)
            const away = absences.filter(a => a.start_date <= d && a.end_date >= d && (!who || a.user_id === who))
            return (
              <div key={d} aria-label={formatDay(d)} role="group" className={`rounded-lg border min-h-32 p-2 ${d === today ? 'border-blue-500 bg-blue-50/40' : ''} ${i >= 5 ? 'bg-slate-50' : ''}`}>
                <div className={`text-xs font-semibold mb-2 ${d === today ? 'text-blue-700' : 'text-slate-500'}`}>{formatDay(d)}</div>
                {away.map(a => (
                  <div key={a.id} className="text-[11px] rounded bg-sky-100 text-sky-900 px-1.5 py-0.5 mb-1 truncate" title={a.note || undefined}>
                    {nameOf(a.user_id)} · {a.kind.toLowerCase()}
                  </div>
                ))}
                <ul className="space-y-1">
                  {list.map(v => (
                    <li key={v.id}>
                      <button type="button" onClick={() => setEditing(v)} className="w-full text-left rounded bg-blue-600 text-white p-2 text-xs hover:opacity-90 cursor-pointer">
                        <div className="font-semibold">{formatVisitTime(v)}</div>
                        <div className="truncate">{v.client_name || 'Geen klant'}</div>
                        <div className="truncate opacity-80">#{v.ticket_id} {v.ticket_title}</div>
                        {!who && <div className="opacity-80">{nameOf(v.user_id)}</div>}
                      </button>
                      <button type="button" onClick={() => onOpenTicket(v.ticket_id)} className="text-[11px] text-blue-700 underline cursor-pointer">Ticket openen</button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </section>
      {user && <CalendarLink />}
    </div>
  )
}
