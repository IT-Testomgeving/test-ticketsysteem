import { SkeletonPanel } from './Skeleton.jsx'
import WorkOrders from './WorkOrders.jsx'
import TicketLabels from './TicketLabels.jsx'
import TicketProject from './TicketProject.jsx'
import { TicketClientDocs } from './ClientDocs.jsx'
import { useRef, useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'
import { slaBadge } from './sla.js'
import { describeHours } from './contracts.js'
import { BalanceBadge } from './BundlesSection.jsx'
import Attachments from './Attachments.jsx'
import Satisfaction from './Satisfaction.jsx'
import TimeEntries from './TimeEntries.jsx'
import Checklist from './Checklist.jsx'
import TicketVisits from './TicketVisits.jsx'
import TicketTimer from './TicketTimer.jsx'
import TicketMerge from './TicketMerge.jsx'
import { uploadAttachment, screenshotName } from './upload.js'
import { mentionQuery, mentionCandidates, splitMentions } from './mentions.js'
import TicketLinks from './TicketLinks.jsx'
import TicketAssets from './TicketAssets.jsx'
import { suggestArticles } from './kbSearch.js'
import { CLOSED_STATUSES } from './sla.js'
import { StickyNote, Phone, Mail, Car, BookOpen } from './icons.js'

export const COMMENT_KINDS = {
  notitie: { label: 'Notitie', icon: StickyNote, button: 'Notitie plaatsen' },
  gebeld: { label: 'Gebeld met klant', icon: Phone, button: 'Telefoongesprek vastleggen' },
  gemaild: { label: 'Gemaild met klant', icon: Mail, button: 'E-mail vastleggen' },
  bezoek: { label: 'Bezoek bij klant', icon: Car, button: 'Bezoek vastleggen' }
}

function eventText(event, nameOf, clientName, contactName) {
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
    case 'client_id':
      if (!to) return <>haalde de klant weg (was <b>{clientName(Number(from)) || 'onbekend'}</b>)</>
      return <>koppelde het ticket aan klant <b>{clientName(Number(to)) || 'onbekend'}</b></>
    case 'contact_id':
      if (!to) return 'haalde de contactpersoon weg'
      return <>zette contactpersoon op <b>{contactName(Number(to)) || 'onbekend'}</b></>
    case 'satisfaction':
      if (!to) return 'wiste de klanttevredenheid'
      return <>legde klanttevredenheid vast: <b>{to === 'positief' ? 'tevreden' : 'niet tevreden'}</b></>
    case 'link_added':
      return <>koppelde ticket <b>#{to}</b></>
    case 'link_removed':
      return <>verwijderde de koppeling met <b>#{from}</b></>
    case 'duplicate_of':
      return <>markeerde dit ticket als dubbel van <b>#{to}</b></>
    case 'has_duplicate':
      return <>markeerde <b>#{to}</b> als dubbel van dit ticket</>
    case 'merged_into':
      return <>voegde dit ticket samen in <b>#{to}</b></>
    case 'merged_from':
      return <>voegde <b>{to}</b> hierin samen</>
    case 'visit_planned':
      return <>plande een bezoek op <b>{formatDate(to)}</b></>
    case 'visit_moved':
      return <>verplaatste het bezoek naar <b>{formatDate(to)}</b></>
    case 'visit_cancelled':
      return <>verwijderde het bezoek van <b>{formatDate(from)}</b></>
    case 'checklist_done':
      return <>vinkte af: <b>{to}</b></>
    case 'checklist_undone':
      return <>zette weer open: <b>{to}</b></>
    case 'recurring':
      return <>maakte dit ticket aan als terugkerende taak (<b>{to}</b>)</>
    case 'asset_added':
      return <>koppelde apparaat <b>{to}</b></>
    case 'work_order':
      return to ? <>maakte werkbon <b>{to}</b> (ondertekend)</> : <>verwijderde werkbon <b>{from}</b></>
    case 'label':
      return to ? <>voegde label <b>{to}</b> toe</> : <>haalde label <b>{from}</b> weg</>
    case 'project':
      return to ? <>koppelde het ticket aan een project</> : <>haalde het ticket uit het project</>
    case 'asset_removed':
      return <>ontkoppelde apparaat <b>{from}</b></>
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

export default function TicketDetail({ ticketId, version, user, users, clients = [], tickets = [], assets = [], articles = [], templates = [], timer = null, onTimerChanged, onOpenArticle, onOpenTicket, onOpenClient, onOpenProject, projects = [], allLabels = [], openSeq, onClose, onChanged, children }) {
  const [tab, setTab] = useState('info')
  // Sluiten met een korte animatie (het scherm schuift weg)
  const [closing, setClosing] = useState(false)
  const requestClose = () => {
    if (closing) return
    setClosing(true)
    const id = ticketId
    const seq = openSeq
    // Alleen dit ticket sluiten: is er intussen (opnieuw) een ticket geopend, dan blijft dat open.
    setTimeout(() => onClose(id, seq), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 180)
  }
  const [closingFor, setClosingFor] = useState(`${ticketId}:${openSeq}`)
  if (closingFor !== `${ticketId}:${openSeq}`) { setClosingFor(`${ticketId}:${openSeq}`); setClosing(false) }
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  // Concept: een halve notitie blijft bewaard (per persoon, per ticket, in deze browser).
  const draftKey = `ictmyday-concept-${user?.id || 'anoniem'}-${ticketId}`
  const [text, setTextState] = useState(() => {
    try { return window.localStorage.getItem(draftKey) || '' } catch { return '' }
  })
  const [draftRestored] = useState(() => Boolean(text))
  const setText = value => {
    setTextState(prev => {
      const next = typeof value === 'function' ? value(prev) : value
      try {
        if (next.trim()) window.localStorage.setItem(draftKey, next)
        else window.localStorage.removeItem(draftKey)
      } catch {
        // Geen opslag beschikbaar: dan geen concept.
      }
      return next
    })
  }
  const [pasteMessage, setPasteMessage] = useState('')
  const [mention, setMention] = useState(null) // { start, query }
  const textRef = useRef(null)
  const candidates = mention ? mentionCandidates(mention.query, users) : []

  function updateMention(e) {
    setMention(mentionQuery(e.target.value, e.target.selectionStart ?? e.target.value.length))
  }

  function pickMention(u) {
    const box = textRef.current
    const caret = box?.selectionStart ?? text.length
    const next = `${text.slice(0, mention.start)}@${u.full_name} ${text.slice(caret)}`
    setText(next)
    setMention(null)
    requestAnimationFrame(() => {
      const pos = mention.start + u.full_name.length + 2
      box?.focus()
      box?.setSelectionRange(pos, pos)
    })
  }

  // Afbeelding plakken in het notitieveld = bijlage toevoegen.
  async function onPaste(e) {
    const files = [...(e.clipboardData?.items || [])].filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean)
    if (!files.length) return
    e.preventDefault()
    setPasteMessage('Screenshot uploaden...')
    let ok = 0
    for (const f of files) {
      const named = new File([f], screenshotName(f.type), { type: f.type })
      if ((await uploadAttachment(ticketId, named)).ok) ok++
    }
    setPasteMessage(ok === files.length ? `${ok === 1 ? 'Screenshot' : `${ok} screenshots`} toegevoegd als bijlage.` : 'Screenshot uploaden mislukt.')
    load()
    onChanged?.()
  }
  const [kind, setKind] = useState('notitie')
  const [sending, setSending] = useState(false)

  const clientName = id => clients.find(c => c.id === id)?.name || null
  const contactName = id => clients.flatMap(c => c.contacts).find(c => c.id === id)?.name || null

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
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose]) // eslint-disable-line react-hooks/exhaustive-deps

  async function addComment(e) {
    e.preventDefault()
    if (!text.trim() || sending) return

    setSending(true)
    try {
      const response = await apiFetch(`/api/tickets/${ticketId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: text, kind })
      })
      if (!response.ok) throw new Error(await readError(response, 'Opmerking plaatsen mislukt.'))

      setText('')
      setKind('notitie')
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
    <div className={`ticket-overlay fixed inset-0 z-40 flex justify-end bg-black/50 ${closing ? 'is-closing pointer-events-none' : ''}`}
      aria-hidden={closing || undefined} inert={closing || undefined} onClick={requestClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-detail-title"
        className="ticket-panel bg-slate-50 w-full max-w-2xl h-full overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10">
        <div className="dialog-header bg-[#101D35] text-white px-4 sm:px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-300">Ticket #{ticketId}</p>
            <h2 id="ticket-detail-title" className="text-base font-semibold">
              {ticket ? ticket.title : 'Laden...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Sluiten"
            className="text-2xl leading-none px-2 hover:text-[#D4DF00] cursor-pointer"
          >
            ×
          </button>
        </div>

        {ticket && (
          <div role="tablist" aria-label="Onderdelen ticket" className="ticket-tabs hidden relative bg-white border-b border-[var(--line)] grid-cols-4">
            {[['info', 'Info'], ['reacties', 'Reacties'], ['werk', 'Werk'], ['meer', 'Meer']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); document.getElementById('ticket-detail-body')?.parentElement?.scrollTo(0, 0) }}
                className={`relative h-12 text-sm cursor-pointer ${tab === id ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>
                {label}{id === 'reacties' && data?.comments?.length ? <span className="ml-1 text-xs text-slate-400">{data.comments.length}</span> : null}
              </button>
            ))}
            <span className="tab-indicator absolute bottom-0 h-[3px] rounded-t bg-[#D4DF00]" aria-hidden="true"
              style={{ width: 'calc(25% - 1.5rem)', left: `calc(${['info', 'reacties', 'werk', 'meer'].indexOf(tab) * 25}% + 0.75rem)` }} />
          </div>
        )}
        </div>

        <div id="ticket-detail-body" className={`ticket-body tab-${tab} p-6 space-y-6`}>
          {!ticket && !error && <SkeletonPanel label="Ticket laden" />}

          {error && (
            <p role="alert" className="bg-red-100 text-red-800 p-3 rounded text-sm">{error}</p>
          )}

          {ticket && (
            <div data-tab="info">
            <section className="bg-white rounded-xl shadow p-4">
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
                <div className="col-span-2 rounded-lg bg-slate-50 p-3">
                  <dt className="text-slate-500">Klant</dt>
                  <dd className="font-semibold text-base">{ticket.client_id ? (clientName(ticket.client_id) || 'Onbekende klant') : 'Geen klant'}</dd>
                  {clients.find(c => c.id === ticket.client_id)?.bundle && (
                    <dd className="mt-1"><BalanceBadge bundle={clients.find(c => c.id === ticket.client_id).bundle} /></dd>
                  )}
                  {ticket.contract_id && (() => {
                    const contract = clients.find(c => c.id === ticket.client_id)?.contracts?.find(c => c.id === ticket.contract_id)
                    return contract && (
                      <dd className="text-xs text-slate-600 mt-1">Contract: <b>{contract.name}</b> ({contract.type}, werktijden {describeHours(contract)})</dd>
                    )
                  })()}
                  {(() => {
                    const client = clients.find(c => c.id === ticket.client_id)
                    const contact = client?.contacts.find(c => c.id === ticket.contact_id)
                    const phone = contact?.phone || client?.phone
                    const email = contact?.email || client?.email
                    return (client || contact) && (
                      <dd className="text-sm mt-1 space-x-3">
                        {contact && <span>{contact.name}{contact.role ? ` (${contact.role})` : ''}</span>}
                        {phone && <a className="text-blue-700 hover:underline" href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a>}
                        {email && <a className="text-blue-700 hover:underline" href={`mailto:${email}?subject=${encodeURIComponent(`Ticket #${ticket.id}: ${ticket.title}`)}`}>{email}</a>}
                      </dd>
                    )
                  })()}
                </div>
                <div>
                  <dt className="text-slate-500">Categorie</dt>
                  <dd className="font-semibold">{ticket.category || 'Geen'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Deadline</dt>
                  <dd className="font-semibold">
                    {ticket.due_at ? formatDate(ticket.due_at) : 'Geen'}
                    {ticket.sla_paused_minutes > 0 && (
                      <span className="block text-xs font-normal text-slate-500">
                        incl. {Math.round(ticket.sla_paused_minutes / 6) / 10} werkuur wachten op klant
                      </span>
                    )}
                    {(() => {
                      const badge = slaBadge(ticket)
                      return badge && !badge.text.startsWith('Deadline') && (
                        <span className={`ml-2 text-xs rounded-full px-2 py-0.5 ${badge.tone}`}>{badge.text}</span>
                      )
                    })()}
                  </dd>
                </div>
                {ticket.response_due_at && (
                  <div>
                    <dt className="text-slate-500">Eerste reactie</dt>
                    <dd className="font-semibold">
                      {ticket.first_response_at
                        ? <>{formatDate(ticket.first_response_at)} <span className={`text-xs rounded-full px-2 py-0.5 ${new Date(ticket.first_response_at) <= new Date(ticket.response_due_at) ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-700'}`}>{new Date(ticket.first_response_at) <= new Date(ticket.response_due_at) ? 'op tijd' : 'te laat'}</span></>
                        : <>vóór {formatDate(ticket.response_due_at)}</>}
                    </dd>
                  </div>
                )}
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
            </div>
          )}

          {ticket && CLOSED_STATUSES.includes(ticket.status) && (
            <div data-tab="info">
            <Satisfaction ticket={ticket} nameOf={nameOf} onChanged={() => { load(); onChanged?.() }} />
            </div>
          )}

          {ticket && !CLOSED_STATUSES.includes(ticket.status) && suggestArticles(articles, ticket).length > 0 && (
            <div data-tab="info">
            <section className="bg-sky-50 border border-sky-200 rounded-xl p-4">
              <h3 className="font-semibold text-sky-900 mb-2">Uit de kennisbank</h3>
              <ul className="space-y-1 text-sm">
                {suggestArticles(articles, ticket).map(a => (
                  <li key={a.id}>
                    <button type="button" onClick={() => onOpenArticle?.(a.id)} className="text-blue-700 hover:underline text-left cursor-pointer">
                      <BookOpen size={13} className="inline align-[-2px] mr-1" aria-hidden="true" />{a.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            </div>
          )}

          {data && ticket && user && user.role !== 'medewerker' && (
            <div data-tab="info">
            <section className="bg-white rounded-xl shadow px-4 py-3" aria-label="Labels">
              <TicketLabels key={ticket.id} ticket={ticket} allLabels={allLabels} onChanged={() => { load(); onChanged?.() }} />
            </section>
            </div>
          )}

          {data && ticket && user && (projects.length > 0 || ticket.project_id) && (
            <div data-tab="info">
            <section className="bg-white rounded-xl shadow px-4 py-3" aria-label="Project van dit ticket">
              <TicketProject ticket={ticket} projects={projects} onOpenProject={onOpenProject} onChanged={() => { load(); onChanged?.() }} />
            </section>
            </div>
          )}

          {data && ticket && user && ticket.client_id && (
            <div data-tab="info">
            <TicketClientDocs key={`docs-${ticket.client_id}`} clientId={ticket.client_id} clientName={clientName(ticket.client_id) || ''} onOpenClient={onOpenClient} />
            </div>
          )}

          {data && ticket && user && user.role !== 'medewerker' && (
            <div data-tab="werk">
            <WorkOrders key={`wo-${ticket.id}`} ticket={ticket} user={user} onChanged={() => { load(); onChanged?.() }}
              contactName={clients.find(c => c.id === ticket.client_id)?.contacts?.find(x => x.id === ticket.contact_id)?.name || ''} />
            </div>
          )}

          {data && ticket && user && (
            <div data-tab="meer">
            <TicketVisits ticket={ticket} tickets={tickets} users={users} clients={clients} user={user} nameOf={nameOf} onChanged={() => { load(); onChanged?.() }} />
            </div>
          )}

          {data && ticket && user && (
            <div data-tab="werk">
            <Checklist ticketId={ticketId} items={data.checklist || []} nameOf={nameOf} onChanged={() => { load(); onChanged?.() }} />
            </div>
          )}

          {data && ticket && (
            <div data-tab="meer">
            <TicketAssets ticket={ticket} linked={data.assets || []} assets={assets} onChanged={() => { load(); onChanged?.() }} />
            </div>
          )}

          {data && ticket && (
            <div data-tab="meer">
            <TicketLinks
              ticket={ticket}
              links={data.links || []}
              tickets={tickets}
              onOpenTicket={id => onOpenTicket?.(id)}
              onChanged={() => { load(); onChanged?.() }}
            />
            </div>
          )}

          {data && ticket && user && (
            <div data-tab="meer">
            <TicketMerge
              ticket={ticket}
              tickets={tickets}
              clientName={id => clientName(id) || ''}
              onMerged={into => { onChanged?.(); onOpenTicket?.(into) }}
            />
            </div>
          )}

          {data && user && (
            <div data-tab="werk">
            <TicketTimer ticketId={ticketId} timer={timer} onChanged={() => { onTimerChanged?.(); load(); onChanged?.() }} />
            </div>
          )}

          {data && (
            <div data-tab="werk">
            <TimeEntries
              ticketId={ticketId}
              entries={data.time_entries || []}
              user={user}
              nameOf={nameOf}
              onChanged={() => { load(); onChanged?.() }}
            />
            </div>
          )}

          {data && (
            <div data-tab="meer">
            <Attachments
              canUpload={user.role !== 'medewerker' || data.ticket.created_by === user.id}
              ticketId={ticketId}
              attachments={data.attachments || []}
              user={user}
              nameOf={nameOf}
              onChanged={() => { load(); onChanged?.() }}
            />
            </div>
          )}

          {data && (
            <div data-tab="reacties">
            <section>
              <h3 className="text-[15px] font-semibold mb-4">Tijdlijn</h3>

              <ol className="space-y-4">
                {timeline.map(entry => {
                  if (entry.kind === 'event') {
                    const ev = entry.item
                    return (
                      <li key={`e${ev.id}`} className="flex gap-3 text-sm text-slate-600 pl-2">
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                        <p>
                          <b className="text-slate-800">{nameOf(ev.actor_id)}</b>{' '}
                          {eventText(ev, nameOf, clientName, contactName)}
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
                        c.kind && c.kind !== 'notitie' ? 'bg-sky-50 border-sky-200' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <span className="h-8 w-8 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                          {initials(author)}
                        </span>
                        <div className="text-sm">
                          <b>{author}</b>
                          <span className="text-slate-500"> · {formatDate(c.created_at)}</span>
                        </div>
                        {c.kind && c.kind !== 'notitie' && COMMENT_KINDS[c.kind] && (
                          <span className="ml-auto text-xs font-bold bg-sky-100 text-sky-900 rounded px-2 py-1">
                            {(() => { const KindIcon = COMMENT_KINDS[c.kind].icon; return <KindIcon size={13} className="inline align-[-2px]" aria-hidden="true" /> })()} {COMMENT_KINDS[c.kind].label}
                          </span>
                        )}
                        {c.internal && (
                          <span className="ml-auto text-xs font-bold bg-amber-200 text-amber-900 rounded px-2 py-1">
                            Interne notitie
                          </span>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-slate-800">
                        {splitMentions(c.body, users).map((part, i) => (typeof part === 'string'
                          ? part
                          : <span key={i} className={`font-semibold rounded px-0.5 ${part.mention.toLowerCase() === `@${(user?.full_name || '').toLowerCase()}` ? 'bg-amber-100 text-amber-900' : 'text-blue-700'}`}>{part.mention}</span>))}
                      </p>
                    </li>
                  )
                })}

                {timeline.length === 0 && (
                  <li className="text-slate-500 text-sm">Nog geen activiteit.</li>
                )}
              </ol>

              <form onSubmit={addComment} className="bg-white rounded-xl shadow p-4 mt-6 space-y-3">
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Soort">
                  {Object.entries(COMMENT_KINDS).map(([key, k]) => (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={kind === key}
                      onClick={() => setKind(key)}
                      className={`rounded-full px-3 py-1 text-sm border cursor-pointer ${
                        kind === key ? 'bg-blue-600 text-white border-[#101D35]' : 'bg-white text-slate-700'
                      }`}
                    >
                      <k.icon size={14} className="inline align-[-2px]" aria-hidden="true" /> {k.label}
                    </button>
                  ))}
                </div>

                {templates.some(t => t.type === 'notitie') && (
                  <select
                    aria-label="Vaste tekst invoegen"
                    className="border rounded-md px-2.5 py-1.5 text-sm"
                    value=""
                    onChange={e => {
                      const t = templates.find(x => String(x.id) === e.target.value)
                      if (t) setText(prev => (prev.trim() ? `${prev.trimEnd()}\n${t.body}` : t.body))
                    }}
                  >
                    <option value="">Vaste tekst invoegen...</option>
                    {templates.filter(t => t.type === 'notitie').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                )}

                <label className="block">
                  <span className="sr-only">Reageren</span>
                  <textarea
                    className="w-full border rounded-md px-3 py-2"
                    rows={3}
                    maxLength={5000}
                    placeholder={kind === 'notitie' ? 'Schrijf een notitie...' : 'Wat is er besproken of afgesproken?'}
                    aria-label="Reageren"
                    ref={textRef}
                    value={text}
                    onChange={e => { setText(e.target.value); updateMention(e) }}
                    onKeyDown={e => {
                      if (candidates.length && (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey))) { e.preventDefault(); pickMention(candidates[0]) }
                      if (e.key === 'Escape' && mention) { e.stopPropagation(); setMention(null) }
                    }}
                    onClick={updateMention}
                    onPaste={onPaste}
                  />
                </label>
                {candidates.length > 0 && (
                  <ul role="listbox" aria-label="Collega noemen" className="border rounded-lg bg-white shadow -mt-1 text-sm overflow-hidden">
                    {candidates.map((u, i) => (
                      <li key={u.id} role="option" aria-selected={i === 0}>
                        <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => pickMention(u)} className={`w-full text-left px-3 py-2 hover:bg-slate-50 cursor-pointer ${i === 0 ? 'bg-slate-50' : ''}`}>
                          @{u.full_name} <span className="text-slate-500 text-xs">{u.email}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-slate-500">
                  {pasteMessage || (draftRestored && text ? 'Concept van de vorige keer teruggezet. ' : '')}Plak een screenshot met Ctrl+V om hem als bijlage toe te voegen.
                </p>

                <div className="flex justify-end">
                  <button
                    disabled={sending || !text.trim()}
                    className="bg-blue-600 text-white rounded-lg px-5 py-2 font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {sending ? 'Opslaan...' : COMMENT_KINDS[kind].button}
                  </button>
                </div>
              </form>
            </section>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
