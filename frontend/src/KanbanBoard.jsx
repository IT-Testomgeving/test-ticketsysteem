import { useState } from 'react'
import { slaBadge, CLOSED_STATUSES } from './sla.js'

const DAY = 24 * 60 * 60 * 1000
const PRIORITY_TONE = { Kritiek: 'border-l-red-600', Hoog: 'border-l-amber-500', Normaal: 'border-l-blue-500', Laag: 'border-l-slate-400' }

function Card({ ticket, now, clientName, nameOf, statuses, onOpen, onMove, showAssignee }) {
  const badge = slaBadge(ticket, now)
  return (
    <article
      draggable
      onDragStart={e => { e.dataTransfer.setData('text/plain', String(ticket.id)); e.dataTransfer.effectAllowed = 'move' }}
      aria-label={`Ticket ${ticket.id}`}
      className={`bg-white rounded-lg shadow-sm border border-l-4 ${PRIORITY_TONE[ticket.priority] || ''} p-2 text-sm cursor-grab active:cursor-grabbing`}
    >
      <button type="button" onClick={() => onOpen(ticket.id)} className="text-left w-full cursor-pointer">
        <span className="text-xs text-slate-500">#{ticket.id} · {ticket.priority}</span>
        <span className="block font-semibold leading-snug hover:underline">{ticket.title}</span>
        {ticket.client_id && <span className="block text-xs text-slate-600 truncate">{clientName(ticket.client_id)}</span>}
      </button>
      <div className="flex items-center justify-between gap-1 mt-1">
        {badge ? <span className={`text-[11px] font-semibold rounded-full px-1.5 py-0.5 ${badge.tone}`}>{badge.text}</span> : <span />}
        {showAssignee && <span className="text-[11px] text-slate-500 truncate">{ticket.assigned_to ? nameOf(ticket.assigned_to) : 'Niemand'}</span>}
      </div>
      {/* Zonder muis: verplaatsen via een keuzelijst */}
      <select
        aria-label={`Verplaats ticket ${ticket.id}`}
        className="mt-1 w-full text-[11px] border rounded p-0.5 bg-transparent"
        value={ticket.status}
        onChange={e => onMove(ticket, e.target.value, ticket.assigned_to ?? null)}
      >
        {statuses.map(s => <option key={s}>{s}</option>)}
      </select>
    </article>
  )
}

function Column({ status, tickets, lane, recentOnly, onToggleRecent, hiddenCount, onDropTicket, children }) {
  const [over, setOver] = useState(false)
  return (
    <div
      role="group"
      aria-label={lane === undefined ? status : `${status}, ${lane.label}`}
      onDragOver={e => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault()
        setOver(false)
        const id = Number(e.dataTransfer.getData('text/plain'))
        if (id) onDropTicket(id, status, lane?.id)
      }}
      className={`rounded-lg p-2 min-h-24 flex flex-col gap-2 transition-colors ${over ? 'bg-blue-100 ring-2 ring-blue-400' : 'bg-slate-100'}`}
    >
      {lane === undefined && (
        <div className="flex items-center justify-between text-xs font-bold text-slate-600 uppercase tracking-wide px-1">
          <span>{status} ({tickets.length + (hiddenCount || 0)})</span>
        </div>
      )}
      {children}
      {hiddenCount > 0 && (
        <button type="button" onClick={onToggleRecent} className="text-xs text-blue-700 underline cursor-pointer text-left px-1">
          {recentOnly ? `Ouder dan 7 dagen tonen (${hiddenCount})` : 'Alleen laatste 7 dagen'}
        </button>
      )}
    </div>
  )
}

export default function KanbanBoard({ tickets, statuses, users, now, clientName, nameOf, onOpen, onMove }) {
  const [lanes, setLanes] = useState(false)
  const [showOld, setShowOld] = useState(false)

  // Opgelost/Gesloten: standaard alleen wat in de laatste 7 dagen is gewijzigd.
  const isOld = t => CLOSED_STATUSES.includes(t.status) && now - Date.parse(t.updated_at || t.created_at) > 7 * DAY
  const visible = showOld ? tickets : tickets.filter(t => !isOld(t))
  const hiddenFor = status => (showOld ? 0 : tickets.filter(t => t.status === status && isOld(t)).length)

  function drop(id, status, laneId) {
    const t = tickets.find(x => x.id === id)
    if (!t) return
    const assigned = laneId === undefined ? t.assigned_to ?? null : laneId
    if (t.status === status && (t.assigned_to ?? null) === assigned) return
    onMove(t, status, assigned)
  }

  const laneList = [
    { id: null, label: 'Niet toegewezen' },
    ...users.filter(u => u.active !== false && u.role !== 'medewerker').map(u => ({ id: u.id, label: u.full_name || u.email }))
  ].filter(l => l.id === null || visible.some(t => t.assigned_to === l.id) || true)

  const cards = list => list.map(t => (
    <Card key={t.id} ticket={t} now={now} clientName={clientName} nameOf={nameOf} statuses={statuses} onOpen={onOpen} onMove={onMove} showAssignee={!lanes} />
  ))
  const cols = { gridTemplateColumns: `repeat(${statuses.length}, minmax(11rem, 1fr))` }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4 mb-3 text-sm">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={lanes} onChange={e => setLanes(e.target.checked)} /> Rijen per collega
        </label>
        <span className="text-slate-500">Sleep een ticket naar een andere kolom{lanes ? ' of rij' : ''} om het te verplaatsen.</span>
      </div>
      <div className="overflow-x-auto pb-2">
        {!lanes ? (
          <div className="grid gap-3" style={cols}>
            {statuses.map(status => {
              const list = visible.filter(t => t.status === status)
              return (
                <Column key={status} status={status} tickets={list} hiddenCount={hiddenFor(status)} recentOnly={!showOld}
                  onToggleRecent={() => setShowOld(v => !v)} onDropTicket={drop}>
                  {cards(list)}
                </Column>
              )
            })}
          </div>
        ) : (
          <div className="space-y-3 min-w-max">
            <div className="grid gap-3 pl-32" style={cols}>
              {statuses.map(s => <div key={s} className="text-xs font-bold text-slate-600 uppercase tracking-wide px-1">{s} ({visible.filter(t => t.status === s).length})</div>)}
            </div>
            {laneList.map(lane => (
              <div key={lane.id ?? 'niemand'} className="flex gap-3" role="row" aria-label={lane.label}>
                <div className="w-29 shrink-0 font-semibold text-sm pt-2 truncate" style={{ width: '7.25rem' }}>{lane.label}</div>
                <div className="grid gap-3 flex-1" style={cols}>
                  {statuses.map(status => {
                    const list = visible.filter(t => t.status === status && (t.assigned_to ?? null) === lane.id)
                    return (
                      <Column key={status} status={status} lane={lane} tickets={list} onDropTicket={drop}>
                        {cards(list)}
                      </Column>
                    )
                  })}
                </div>
              </div>
            ))}
            {!showOld && tickets.some(isOld) && (
              <button type="button" onClick={() => setShowOld(true)} className="text-xs text-blue-700 underline cursor-pointer">Ook opgeloste/gesloten tickets ouder dan 7 dagen tonen</button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
