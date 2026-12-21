import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'
import { slaBadge } from './sla.js'
import Attachments from './Attachments.jsx'

function eventText(event, nameOf) {
  const from = event.old_value
  const to = event.new_value

  switch (event.type) {
    case 'created':
      return 'heeft het ticket aangemaakt'
    case 'status':
      return <>zette de status van <b>{from}</b> naar <b>{to}</b></>
    case 'priority':
      return <>wijzigde de prioriteit van <b>{from}</b> naar <b>{to}</b></>
    case 'category':
      return <>wijzigde de categorie van <b>{from || 'geen'}</b> naar <b>{to || 'geen'}</b></>
    case 'title':
      return <>wijzigde de titel van <b>“{from}”</b> naar <b>“{to}”</b></>
    case 'description':
      return 'wijzigde de omschrijving'
    case 'assigned_to':
      if (!to) return <>haalde de toewijzing weg (was <b>{nameOf(from)}</b>)</>
      return <>wees het ticket toe aan <b>{nameOf(to)}</b></>
    case 'attachment_added':
      return <>voegde bijlage <b>{to}</b> toe</>
    case 'attachment_removed':
      return <>verwijderde bijlage <b>{from}</b></>
    default:
      return `wijzigde ${event.type}`
  }
}

function initials(name) {
  return (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('')
}

export default function TicketDetail({ ticketId, version, user, users, onClose, onChanged, children }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [internal, setInternal] = useState(false)
  const [sending, setSending] = useState(false)

  const canWriteInternal = user && user.role !== 'medewerker'

  function nameOf(id) {
    if (!id) return 'onbekend'
    const found = users.find(u => u.id === id)
    return found ? (found.full_name || found.email) : 'onbekende collega'
  }

  async function load() {
    try {
      const response = await apiFetch(`/api/tickets/${ticketId}`)
      if (!response.ok) throw new Error(await readError(response, 'Ticket ophalen mislukt.'))
      setData(await response.json())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    load()
  }, [ticketId, version])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function addComment(e) {
    e.preventDefault()
    if (!text.trim() || sending) return

    setSending(true)
    try {
      const response = await apiFetch(`/api/tickets/${ticketId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: text, internal: canWriteInternal && internal })
      })
      if (!response.ok) throw new Error(await readError(response, 'Opmerking plaatsen mislukt.'))

      setText('')
      setInternal(false)
      setSending(false)
      // Herladen op de achtergrond; de knop is meteen weer bruikbaar.
      load()
      onChanged?.()
    } catch (err) {
      setError(err.name === 'TimeoutError' ? 'De server reageert niet. Probeer het opnieuw.' : err.message)
      setSending(false)
    }
  }

  const timeline = data
    ? [
        ...data.comments.map(c => ({ kind: 'comment', at: c.created_at, item: c })),
        ...data.events.map(ev => ({ kind: 'event', at: ev.created_at, item: ev }))
      ].sort((a, b) => new Date(a.at) - new Date(b.at))
    : []

  const ticket = data?.ticket

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-detail-title"
        className="bg-slate-50 w-full max-w-2xl h-full overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-[#101D35] text-white px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-300">Ticket #{ticketId}</p>
            <h2 id="ticket-detail-title" className="text-xl font-bold">
              {ticket ? ticket.title : 'Laden...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="text-2xl leading-none px-2 hover:text-[#D4DF00] cursor-pointer"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <p role="alert" className="bg-red-100 text-red-800 p-3 rounded text-sm">{error}</p>
          )}

          {ticket && (
            <section className="bg-white rounded-xl shadow p-5">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-slate-500">Status</dt>
                  <dd className="font-semibold">{ticket.status}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Prioriteit</dt>
                  <dd className="font-semibold">{ticket.priority}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Toegewezen aan</dt>
                  <dd className="font-semibold">
                    {ticket.assigned_to ? nameOf(ticket.assigned_to) : 'Niemand'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Categorie</dt>
                  <dd className="font-semibold">{ticket.category || 'Geen'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Deadline</dt>
                  <dd className="font-semibold">
                    {ticket.due_at ? formatDate(ticket.due_at) : 'Geen'}
                    {(() => {
                      const badge = slaBadge(ticket)
                      return badge && !badge.text.startsWith('Deadline') && (
                        <span className={`ml-2 text-xs rounded-full px-2 py-0.5 ${badge.tone}`}>{badge.text}</span>
                      )
                    })()}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Aangemaakt</dt>
                  <dd className="font-semibold">
                    {formatDate(ticket.created_at)}
                    {ticket.created_by && <span className="font-normal"> door {nameOf(ticket.created_by)}</span>}
                  </dd>
                </div>
              </dl>

              {children?.(ticket)}

              <div className="mt-5">
                <h3 className="text-sm text-slate-500 mb-1">Omschrijving</h3>
                <p className="whitespace-pre-wrap text-slate-800">
                  {ticket.description || <span className="text-slate-400">Geen omschrijving.</span>}
                </p>
              </div>
            </section>
          )}

          {data && (
            <Attachments
              canUpload={user.role !== 'medewerker' || data.ticket.created_by === user.id}
              ticketId={ticketId}
              attachments={data.attachments || []}
              user={user}
              nameOf={nameOf}
              onChanged={() => { load(); onChanged?.() }}
            />
          )}

          {data && (
            <section>
              <h3 className="text-lg font-bold mb-4">Tijdlijn</h3>

              <ol className="space-y-4">
                {timeline.map(entry => {
                  if (entry.kind === 'event') {
                    const ev = entry.item
                    return (
                      <li key={`e${ev.id}`} className="flex gap-3 text-sm text-slate-600 pl-2">
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                        <p>
                          <b className="text-slate-800">{nameOf(ev.actor_id)}</b>{' '}
                          {eventText(ev, nameOf)}
                          <span className="text-slate-400"> · {formatDate(ev.created_at)}</span>
                        </p>
                      </li>
                    )
                  }

                  const c = entry.item
                  const author = nameOf(c.author_id)
                  return (
                    <li
                      key={`c${c.id}`}
                      className={`rounded-xl p-4 shadow-sm border ${
                        c.internal ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <span className="h-8 w-8 rounded-full bg-[#101D35] text-white text-xs font-bold flex items-center justify-center">
                          {initials(author)}
                        </span>
                        <div className="text-sm">
                          <b>{author}</b>
                          <span className="text-slate-500"> · {formatDate(c.created_at)}</span>
                        </div>
                        {c.internal && (
                          <span className="ml-auto text-xs font-bold bg-amber-200 text-amber-900 rounded px-2 py-1">
                            Interne notitie
                          </span>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-slate-800">{c.body}</p>
                    </li>
                  )
                })}

                {timeline.length === 0 && (
                  <li className="text-slate-500 text-sm">Nog geen activiteit.</li>
                )}
              </ol>

              <form onSubmit={addComment} className="bg-white rounded-xl shadow p-4 mt-6 space-y-3">
                <label className="block">
                  <span className="font-semibold">Reageren</span>
                  <textarea
                    className={`w-full border rounded-lg p-3 mt-1 ${internal ? 'bg-amber-50 border-amber-300' : ''}`}
                    rows={3}
                    maxLength={5000}
                    placeholder={internal ? 'Interne notitie (alleen zichtbaar voor ICT)...' : 'Schrijf een opmerking...'}
                    value={text}
                    onChange={e => setText(e.target.value)}
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  {canWriteInternal ? (
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={internal}
                        onChange={e => setInternal(e.target.checked)}
                      />
                      Interne notitie (alleen ICT en beheerders)
                    </label>
                  ) : <span />}

                  <button
                    disabled={sending || !text.trim()}
                    className="bg-blue-600 text-white rounded-lg px-5 py-2 font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {sending ? 'Plaatsen...' : internal ? 'Notitie plaatsen' : 'Plaatsen'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      </aside>
    </div>
  )
}
