import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { CLOSED_STATUSES } from './sla.js'
import { ArrowLeft, Plus, Pencil, Trash2, FolderKanban, CheckSquare } from './icons.js'
import { SkeletonLines } from './Skeleton.jsx'
import { formatHours, phasesToText, textToPhases, dmy, daysLeft } from './projects.js'

const STATUSES = ['Gepland', 'Actief', 'On hold', 'Afgerond']
const STATUS_TONE = {
  Gepland: 'bg-slate-100 text-slate-700',
  Actief: 'bg-blue-100 text-blue-800',
  'On hold': 'bg-amber-100 text-amber-800',
  Afgerond: 'bg-green-100 text-green-800'
}
const BUDGET_TONE = { ok: 'bg-blue-600', bijna: 'bg-amber-500', over: 'bg-red-600' }
const input = 'w-full border rounded-md px-2.5 py-1.5'

async function send(url, method, body) {
  const response = await apiFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
  return response.json().catch(() => ({}))
}

function Bar({ value, tone = 'bg-blue-600', label }) {
  return (
    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden" role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full ${tone}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

function HoursCell({ p }) {
  const budget = Number(p.budget_hours) || 0
  const pct = budget ? (p.minutes / 60 / budget) * 100 : 0
  return (
    <div className="min-w-28">
      <div className={`text-sm tabular-nums ${p.budget_state === 'over' ? 'text-red-700 font-medium' : p.budget_state === 'bijna' ? 'text-amber-700' : ''}`}>
        {formatHours(p.minutes)}{budget ? ` / ${formatHours(budget * 60)}` : ''}
      </div>
      {budget > 0 && <Bar value={pct} tone={BUDGET_TONE[p.budget_state]} label={`Budget ${p.name}`} />}
    </div>
  )
}

function ProjectForm({ initial, users, clients, templates, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState({
    name: '', description: '', client_id: '', owner_id: '', status: 'Gepland', start_date: '', due_date: '', budget_hours: '', template_id: '',
    ...initial
  })
  const set = key => e => setForm({ ...form, [key]: e.target.value })
  const isNew = !initial?.id
  return (
    <form
      aria-label={isNew ? 'Nieuw project' : 'Project bewerken'}
      onSubmit={e => {
        e.preventDefault()
        onSubmit({
          name: form.name, description: form.description || null, client_id: form.client_id || null, owner_id: form.owner_id || null,
          status: form.status, start_date: form.start_date || null, due_date: form.due_date || null, budget_hours: form.budget_hours === '' ? null : form.budget_hours,
          ...(isNew && form.template_id ? { template_id: Number(form.template_id) } : {})
        })
      }}
      className="grid sm:grid-cols-2 gap-x-4 gap-y-2.5"
    >
      <label className="text-sm sm:col-span-2"><span className="text-slate-600">Naam *</span>
        <input className={input} required maxLength={120} value={form.name} onChange={set('name')} placeholder="bijv. Kantoorverhuizing De Korrel" />
      </label>
      {isNew && templates.length > 0 && (
        <label className="text-sm sm:col-span-2"><span className="text-slate-600">Sjabloon</span>
          <select className={input} value={form.template_id} onChange={set('template_id')}>
            <option value="">Geen sjabloon (leeg project)</option>
            {templates.map(t => <option key={t.id} value={t.id}>{t.name} ({t.phases.length} fasen, {t.phases.reduce((n, p) => n + p.tasks.length, 0)} taken)</option>)}
          </select>
        </label>
      )}
      <label className="text-sm"><span className="text-slate-600">Klant</span>
        <select className={input} value={form.client_id ?? ''} onChange={set('client_id')}>
          <option value="">Geen klant (intern)</option>
          {clients.filter(c => c.active || c.id === Number(form.client_id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="text-sm"><span className="text-slate-600">Projectleider</span>
        <select className={input} value={form.owner_id ?? ''} onChange={set('owner_id')}>
          <option value="">Niemand</option>
          {users.filter(u => u.active && u.role !== 'medewerker').map(u => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
        </select>
      </label>
      <label className="text-sm"><span className="text-slate-600">Status</span>
        <select className={input} value={form.status} onChange={set('status')}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>
      </label>
      <label className="text-sm"><span className="text-slate-600">Budget (uren)</span>
        <input className={input} inputMode="decimal" value={form.budget_hours ?? ''} onChange={set('budget_hours')} placeholder={isNew ? 'leeg = uit sjabloon of geen' : 'geen budget'} />
      </label>
      <label className="text-sm"><span className="text-slate-600">Startdatum</span>
        <input className={input} type="date" value={form.start_date || ''} onChange={set('start_date')} />
      </label>
      <label className="text-sm"><span className="text-slate-600">Deadline</span>
        <input className={input} type="date" value={form.due_date || ''} onChange={set('due_date')} />
      </label>
      <label className="text-sm sm:col-span-2"><span className="text-slate-600">Omschrijving</span>
        <textarea className={input} rows={3} maxLength={5000} value={form.description || ''} onChange={set('description')} />
      </label>
      <div className="sm:col-span-2 flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">{submitLabel}</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

function TaskRow({ t, nameOf, onOpenTicket }) {
  const closed = CLOSED_STATUSES.includes(t.status)
  return (
    <li className="flex items-center gap-3 px-3 py-2 text-sm">
      <span className={`w-4 h-4 shrink-0 rounded border flex items-center justify-center ${closed ? 'bg-green-600 border-green-600 text-white' : 'border-slate-300'}`} aria-hidden="true">
        {closed && <CheckSquare size={11} />}
      </span>
      <button type="button" onClick={() => onOpenTicket(t.id)} className={`text-left flex-1 min-w-0 truncate hover:underline cursor-pointer ${closed ? 'text-slate-500 line-through' : ''}`}>
        <span className="text-slate-400 tabular-nums">#{t.id}</span> {t.title}
      </button>
      <span className="text-xs text-slate-500 hidden sm:inline">{t.assigned_to ? nameOf(t.assigned_to) : 'Niet toegewezen'}</span>
      <span className="text-xs rounded px-1.5 py-0.5 bg-slate-100 text-slate-700 shrink-0">{t.status}</span>
    </li>
  )
}

function AddTask({ project, phaseId, onAdded }) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  async function add(e) {
    e.preventDefault()
    if (!title.trim()) return
    try {
      onAdded(await send(`/api/projects/${project.id}/tickets`, 'POST', { title, phase_id: phaseId }))
      setTitle('')
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <form onSubmit={add} className="flex gap-2 px-3 py-2 border-t">
      <input className="flex-1 border rounded-md px-2.5 py-1 text-sm" aria-label={`Nieuwe taak${phaseId ? '' : ' zonder fase'}`} placeholder="Nieuwe taak (wordt een ticket)" maxLength={200} value={title} onChange={e => setTitle(e.target.value)} />
      <button className="border rounded-md px-2.5 py-1 text-sm cursor-pointer">Toevoegen</button>
      {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
    </form>
  )
}

function ProjectDetail({ id, users, clients, tickets, nameOf, onBack, onOpenTicket, onTicketsChanged, onListChanged }) {
  const [p, setP] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(false)
  const [phaseName, setPhaseName] = useState('')
  const [linkId, setLinkId] = useState('')
  const clientName = cid => clients.find(c => c.id === cid)?.name

  // Opnieuw laden als tickets van dit project elders veranderen (status, toewijzing).
  const signature = useMemo(() => tickets.filter(t => t.project_id === id).map(t => `${t.id}:${t.status}:${t.assigned_to}:${t.phase_id}`).join('|'), [tickets, id])

  const load = useCallback(async () => {
    try {
      const response = await apiFetch(`/api/projects/${id}`)
      if (!response.ok) throw new Error(await readError(response, 'Project ophalen mislukt.'))
      setP(await response.json())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [id])
  useEffect(() => { load() }, [load, signature])

  function changed(next, text) {
    setP(next)
    if (text) setMessage(text)
    onTicketsChanged?.()
    onListChanged?.()
  }

  async function act(fn, text) {
    try {
      const next = await fn()
      changed(next, text)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  if (!p) return <section className="bg-white rounded-xl shadow p-4">{error ? <p role="alert" className="text-red-700">{error}</p> : <SkeletonLines rows={3} label="Project laden" />}</section>

  const budget = Number(p.budget_hours) || 0
  const loose = p.tickets.filter(t => !t.phase_id)
  const linkable = tickets.filter(t => !t.project_id && !CLOSED_STATUSES.includes(t.status) && (!p.client_id || t.client_id === p.client_id))
  const left = daysLeft(p.due_date)

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 cursor-pointer">
        <ArrowLeft size={14} aria-hidden="true" /> Alle projecten
      </button>

      <section className="bg-white rounded-xl shadow p-4" aria-label={`Project ${p.name}`}>
        {editing ? (
          <ProjectForm initial={p} users={users} clients={clients} templates={[]} submitLabel="Opslaan" onCancel={() => setEditing(false)}
            onSubmit={body => act(async () => { const next = await send(`/api/projects/${p.id}`, 'PATCH', body); setEditing(false); return next }, 'Project bijgewerkt.')} />
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-xl font-semibold">{p.name}</h3>
                <p className="text-sm text-slate-500">
                  {p.client_id ? clientName(p.client_id) : 'Intern project'}
                  {p.owner_id && <> · projectleider {nameOf(p.owner_id)}</>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select aria-label="Projectstatus" value={p.status} onChange={e => act(() => send(`/api/projects/${p.id}`, 'PATCH', { status: e.target.value }), `Status: ${e.target.value}.`)}
                  className={`text-sm rounded-md px-2 py-1 border-0 font-medium ${STATUS_TONE[p.status]}`}>
                  {STATUSES.map(s => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 border rounded-md px-2.5 py-1 text-sm cursor-pointer"><Pencil size={13} aria-hidden="true" /> Bewerken</button>
                <button type="button" aria-label="Project verwijderen"
                  onClick={async () => {
                    if (!window.confirm(`Project "${p.name}" verwijderen? De tickets blijven bestaan, maar horen dan bij geen project meer.`)) return
                    try { await send(`/api/projects/${p.id}`, 'DELETE'); onTicketsChanged?.(); onListChanged?.(); onBack() } catch (err) { setError(err.message) }
                  }}
                  className="text-red-700 rounded-md px-2 py-1 hover:bg-red-50 cursor-pointer"><Trash2 size={15} aria-hidden="true" /></button>
              </div>
            </div>
            {p.description && <p className="text-sm text-slate-700 whitespace-pre-wrap mt-3">{p.description}</p>}

            <dl className="grid sm:grid-cols-4 gap-4 mt-4 text-sm">
              <div>
                <dt className="text-slate-500">Voortgang</dt>
                <dd className="font-medium tabular-nums mb-1">{p.progress}% <span className="font-normal text-slate-500">({p.ticket_count - p.open_count} van {p.ticket_count} taken klaar)</span></dd>
                <Bar value={p.progress} tone="bg-green-600" label="Voortgang" />
              </div>
              <div>
                <dt className="text-slate-500">Uren</dt>
                <dd className={`font-medium tabular-nums mb-1 ${p.budget_state === 'over' ? 'text-red-700' : p.budget_state === 'bijna' ? 'text-amber-700' : ''}`}>
                  {formatHours(p.minutes)}{budget ? ` van ${formatHours(budget * 60)}` : ' (geen budget)'}
                </dd>
                {budget > 0 && <Bar value={(p.minutes / 60 / budget) * 100} tone={BUDGET_TONE[p.budget_state]} label="Budget" />}
              </div>
              <div><dt className="text-slate-500">Start</dt><dd className="font-medium">{p.start_date ? dmy(p.start_date) : '–'}</dd></div>
              <div>
                <dt className="text-slate-500">Deadline</dt>
                <dd className="font-medium">
                  {p.due_date ? dmy(p.due_date) : '–'}
                  {p.due_date && p.status !== 'Afgerond' && left !== null && (
                    <span className={`ml-2 text-xs rounded px-1.5 py-0.5 ${left < 0 ? 'bg-red-100 text-red-800' : left <= 7 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                      {left < 0 ? `${-left} dagen te laat` : left === 0 ? 'vandaag' : `nog ${left} dagen`}
                    </span>
                  )}
                </dd>
              </div>
            </dl>
            {p.budget_state === 'over' && <p role="alert" className="mt-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md px-3 py-2">Het urenbudget is overschreden.</p>}
            {p.budget_state === 'bijna' && <p className="mt-3 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">Meer dan 80% van het urenbudget is gebruikt.</p>}
          </>
        )}
        {(error || message) && <p role={error ? 'alert' : 'status'} className={`text-sm mt-3 ${error ? 'text-red-700' : 'text-green-700'}`}>{error || message}</p>}
      </section>

      {p.phases.map((ph, i) => (
        <section key={ph.id} className="bg-white rounded-xl shadow" aria-label={`Fase ${ph.name}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-b">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs text-slate-400 tabular-nums">{i + 1}</span>
              <h4 className={`font-semibold ${ph.complete ? 'text-slate-500' : ''}`}>{ph.name}</h4>
              {ph.complete && <span className="text-xs rounded px-1.5 py-0.5 bg-green-100 text-green-800">Afgerond</span>}
              <span className="text-xs text-slate-500">{ph.ticket_count - ph.open_count}/{ph.ticket_count}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <label className="text-slate-600 flex items-center gap-1">Deadline
                <input type="date" className="border rounded-md px-1.5 py-0.5 text-sm" aria-label={`Deadline fase ${ph.name}`} value={ph.due_date || ''}
                  onChange={e => act(() => send(`/api/phases/${ph.id}`, 'PATCH', { due_date: e.target.value || null }))} />
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={ph.done} onChange={e => act(() => send(`/api/phases/${ph.id}`, 'PATCH', { done: e.target.checked }))} />
                Afgevinkt
              </label>
              <button type="button" aria-label={`Fase ${ph.name} verwijderen`} className="text-red-700 rounded-md px-1.5 py-1 hover:bg-red-50 cursor-pointer"
                onClick={() => window.confirm(`Fase "${ph.name}" verwijderen? De tickets blijven in het project.`) && act(() => send(`/api/phases/${ph.id}`, 'DELETE'))}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
          <ul className="divide-y empty:hidden">
            {p.tickets.filter(t => t.phase_id === ph.id).map(t => <TaskRow key={t.id} t={t} nameOf={nameOf} onOpenTicket={onOpenTicket} />)}
          </ul>
          <AddTask project={p} phaseId={ph.id} onAdded={next => changed(next)} />
        </section>
      ))}

      <section className="bg-white rounded-xl shadow" aria-label="Taken zonder fase">
        <div className="px-3 py-2.5 border-b"><h4 className="font-semibold">{p.phases.length ? 'Zonder fase' : 'Taken'}</h4></div>
        <ul className="divide-y empty:hidden">{loose.map(t => <TaskRow key={t.id} t={t} nameOf={nameOf} onOpenTicket={onOpenTicket} />)}</ul>
        {!loose.length && <p className="px-3 py-2 text-sm text-slate-500">Geen losse taken.</p>}
        <AddTask project={p} phaseId={null} onAdded={next => changed(next)} />
      </section>

      <section className="bg-white rounded-xl shadow p-4 grid sm:grid-cols-2 gap-4">
        <form onSubmit={e => { e.preventDefault(); if (phaseName.trim()) act(async () => { const next = await send(`/api/projects/${p.id}/phases`, 'POST', { name: phaseName }); setPhaseName(''); return next }, 'Fase toegevoegd.') }} className="flex gap-2">
          <input className="flex-1 border rounded-md px-2.5 py-1.5 text-sm" aria-label="Naam nieuwe fase" placeholder="Nieuwe fase, bijv. Nazorg" maxLength={80} value={phaseName} onChange={e => setPhaseName(e.target.value)} />
          <button className="inline-flex items-center gap-1 border rounded-md px-2.5 py-1.5 text-sm cursor-pointer"><Plus size={13} aria-hidden="true" /> Fase toevoegen</button>
        </form>
        <form onSubmit={e => {
          e.preventDefault()
          if (!linkId) return
          act(async () => { await send(`/api/tickets/${linkId}/project`, 'PUT', { project_id: p.id }); setLinkId(''); const r = await apiFetch(`/api/projects/${p.id}`); return r.json() }, `Ticket #${linkId} gekoppeld.`)
        }} className="flex gap-2">
          <select className="flex-1 border rounded-md px-2.5 py-1.5 text-sm min-w-0" aria-label="Bestaand ticket koppelen" value={linkId} onChange={e => setLinkId(e.target.value)}>
            <option value="">Bestaand ticket koppelen…</option>
            {linkable.map(t => <option key={t.id} value={t.id}>#{t.id} {t.title}</option>)}
          </select>
          <button className="border rounded-md px-2.5 py-1.5 text-sm cursor-pointer" disabled={!linkId}>Koppelen</button>
        </form>
      </section>
    </div>
  )
}

function TemplatesTab({ templates, onChanged }) {
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(null)
  const [message, setMessage] = useState(null)

  function start(t) {
    setEditing(t ? t.id : 'new')
    setForm(t ? { name: t.name, description: t.description || '', budget_hours: t.budget_hours ?? '', phases: phasesToText(t.phases) } : { name: '', description: '', budget_hours: '', phases: '' })
    setMessage(null)
  }

  async function save(e) {
    e.preventDefault()
    const body = { name: form.name, description: form.description || null, budget_hours: form.budget_hours === '' ? null : form.budget_hours, phases: textToPhases(form.phases) }
    try {
      if (editing === 'new') await send('/api/project-templates', 'POST', body)
      else await send(`/api/project-templates/${editing}`, 'PATCH', body)
      setMessage({ ok: true, text: `Sjabloon "${form.name.trim()}" opgeslagen.` })
      setEditing(null)
      onChanged()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  async function remove(t) {
    if (!window.confirm(`Sjabloon "${t.name}" verwijderen?`)) return
    try {
      await send(`/api/project-templates/${t.id}`, 'DELETE')
      setMessage({ ok: true, text: `Sjabloon "${t.name}" verwijderd.` })
      onChanged()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Projectsjablonen">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold">Projectsjablonen ({templates.length})</h3>
        {editing === null && <button type="button" onClick={() => start(null)} className="inline-flex items-center gap-1.5 border rounded-md px-2.5 py-1 text-sm cursor-pointer"><Plus size={13} aria-hidden="true" /> Nieuw sjabloon</button>}
      </div>
      {message && <p role={message.ok ? 'status' : 'alert'} className={`text-sm mb-2 ${message.ok ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>}
      {editing !== null && (
        <form onSubmit={save} aria-label="Sjabloon bewerken" className="grid sm:grid-cols-2 gap-2.5 border rounded-md p-3 bg-slate-50 mb-3">
          <label className="text-sm"><span className="text-slate-600">Naam *</span><input className={`${input} bg-white`} required maxLength={80} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
          <label className="text-sm"><span className="text-slate-600">Budget (uren)</span><input className={`${input} bg-white`} inputMode="decimal" value={form.budget_hours} onChange={e => setForm({ ...form, budget_hours: e.target.value })} /></label>
          <label className="text-sm sm:col-span-2"><span className="text-slate-600">Omschrijving</span><input className={`${input} bg-white`} maxLength={2000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
          <label className="text-sm sm:col-span-2"><span className="text-slate-600">Fasen en taken</span>
            <textarea className={`${input} bg-white font-mono text-[13px]`} rows={10} value={form.phases} onChange={e => setForm({ ...form, phases: e.target.value })}
              placeholder={'Voorbereiden\n- Hardware bestellen\n- Account aanmaken [Hoog]\nInrichten\n- Pc installeren'} />
            <span className="text-xs text-slate-500">Een regel zonder streepje is een fase; regels met "- " zijn taken in die fase. Zet [Laag], [Hoog] of [Kritiek] achter een taak voor een andere prioriteit.</span>
          </label>
          <div className="sm:col-span-2 flex gap-2">
            <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">Sjabloon opslaan</button>
            <button type="button" onClick={() => setEditing(null)} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
          </div>
        </form>
      )}
      {!templates.length && <p className="text-sm text-slate-500">Nog geen sjablonen.</p>}
      <ul className="divide-y border rounded-md empty:hidden">
        {templates.map(t => (
          <li key={t.id} className="px-3 py-2.5 flex items-start justify-between gap-3 text-sm">
            <div className="min-w-0">
              <div className="font-medium">{t.name}</div>
              <div className="text-slate-500">
                {t.phases.map(ph => `${ph.name} (${ph.tasks.length})`).join(' › ') || 'Geen fasen'}
                {t.budget_hours ? ` · budget ${formatHours(Number(t.budget_hours) * 60)}` : ''}
              </div>
            </div>
            <div className="flex gap-1 shrink-0">
              <button type="button" onClick={() => start(t)} aria-label={`Sjabloon ${t.name} bewerken`} className="rounded-md px-2 py-1 hover:bg-slate-100 cursor-pointer"><Pencil size={14} aria-hidden="true" /></button>
              <button type="button" onClick={() => remove(t)} aria-label={`Sjabloon ${t.name} verwijderen`} className="text-red-700 rounded-md px-2 py-1 hover:bg-red-50 cursor-pointer"><Trash2 size={14} aria-hidden="true" /></button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function ProjectsPage({ users, clients, tickets, nameOf, onOpenTicket, onTicketsChanged, openId, onOpen }) {
  const [projects, setProjects] = useState([])
  const [templates, setTemplates] = useState([])
  const [error, setError] = useState('')
  const [view, setView] = useState('open')
  const [creating, setCreating] = useState(false)
  const clientName = cid => clients.find(c => c.id === cid)?.name

  const load = useCallback(async () => {
    try {
      const [pr, tr] = await Promise.all([apiFetch('/api/projects'), apiFetch('/api/project-templates')])
      if (!pr.ok) throw new Error(await readError(pr, 'Projecten ophalen mislukt.'))
      setProjects(await pr.json())
      if (tr.ok) setTemplates(await tr.json())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])
  useEffect(() => { load() }, [load])

  if (openId) {
    return (
      <ProjectDetail key={openId} id={openId} users={users} clients={clients} tickets={tickets} nameOf={nameOf}
        onBack={() => { onOpen(null); load() }} onOpenTicket={onOpenTicket} onTicketsChanged={onTicketsChanged} onListChanged={load} />
    )
  }

  const counts = {
    open: projects.filter(p => p.status !== 'Afgerond').length,
    afgerond: projects.filter(p => p.status === 'Afgerond').length
  }
  const shown = view === 'open' ? projects.filter(p => p.status !== 'Afgerond') : view === 'afgerond' ? projects.filter(p => p.status === 'Afgerond') : projects

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Projecten tonen" className="flex gap-1 border-b">
          {[['open', `Lopend (${counts.open})`], ['afgerond', `Afgerond (${counts.afgerond})`], ['sjablonen', `Sjablonen (${templates.length})`]].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
              className={`px-3 py-2 text-sm -mb-px border-b-2 cursor-pointer ${view === id ? 'border-blue-600 font-medium' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{label}</button>
          ))}
        </div>
        {!creating && view !== 'sjablonen' && (
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-1.5 bg-blue-600 text-white rounded-md px-3 py-1.5 text-sm font-semibold cursor-pointer">
            <Plus size={14} aria-hidden="true" /> Nieuw project
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      {creating && (
        <section className="bg-white rounded-xl shadow p-4 max-w-3xl">
          <h3 className="text-[15px] font-semibold mb-3">Nieuw project</h3>
          <ProjectForm users={users} clients={clients} templates={templates} submitLabel="Project aanmaken" onCancel={() => setCreating(false)}
            onSubmit={async body => {
              try {
                const created = await send('/api/projects', 'POST', body)
                setCreating(false)
                onTicketsChanged?.()
                await load()
                onOpen(created.id)
              } catch (err) {
                setError(err.message)
              }
            }} />
        </section>
      )}

      {view === 'sjablonen' ? (
        <TemplatesTab templates={templates} onChanged={load} />
      ) : (
        <section className="bg-white rounded-xl shadow p-4">
          {shown.length ? (
            <div className="overflow-x-auto">
              <table className="data-table w-full text-[13px]">
                <thead>
                  <tr><th>Project</th><th className="w-28">Status</th><th className="w-36">Projectleider</th><th className="w-40">Deadline</th><th className="w-40">Voortgang</th><th className="w-36">Uren</th></tr>
                </thead>
                <tbody>
                  {shown.map(p => {
                    const left = daysLeft(p.due_date)
                    return (
                      <tr key={p.id} data-project-row>
                        <td>
                          <button type="button" onClick={() => onOpen(p.id)} className="text-left font-medium hover:underline cursor-pointer inline-flex items-center gap-2">
                            <FolderKanban size={14} className="text-slate-400 shrink-0" aria-hidden="true" />{p.name}
                          </button>
                          <div className="text-xs text-slate-500 ml-6">{p.client_id ? clientName(p.client_id) : 'Intern'} · {p.open_count} open van {p.ticket_count}</div>
                        </td>
                        <td><span className={`text-xs rounded px-1.5 py-0.5 font-medium ${STATUS_TONE[p.status]}`}>{p.status}</span></td>
                        <td className="text-sm">{p.owner_id ? nameOf(p.owner_id) : <span className="text-slate-400">–</span>}</td>
                        <td className="text-sm">
                          {p.due_date ? dmy(p.due_date) : <span className="text-slate-400">–</span>}
                          {p.due_date && p.status !== 'Afgerond' && left !== null && left < 0 && <span className="ml-1.5 text-xs rounded px-1.5 py-0.5 bg-red-100 text-red-800">te laat</span>}
                        </td>
                        <td>
                          <div className="text-sm tabular-nums">{p.progress}%</div>
                          <Bar value={p.progress} tone="bg-green-600" label={`Voortgang ${p.name}`} />
                        </td>
                        <td><HoursCell p={p} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">{view === 'afgerond' ? 'Nog geen afgeronde projecten.' : 'Geen lopende projecten. Maak een project voor grotere klussen, zoals een migratie of verhuizing.'}</p>
          )}
        </section>
      )}
    </div>
  )
}
