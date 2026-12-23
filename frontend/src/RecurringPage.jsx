import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'

const DAYS = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag']
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
const EMPTY = { title: '', description: '', client_id: '', category: '', priority: 'Normaal', assigned_to: '', frequency: 'wekelijks', weekday: 1, day_of_month: 1, month: 1 }

function formatDay(day) {
  return day ? new Date(day + 'T12:00:00Z').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '–'
}

function TaskForm({ initial, clients, categories, users, onSave, onCancel }) {
  const [f, setF] = useState({ ...EMPTY, ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? EMPTY[k] ?? ''])) })
  const set = (k, num) => e => setF({ ...f, [k]: num ? Number(e.target.value) : e.target.value })
  const input = 'w-full border rounded-md px-2.5 py-1.5 mt-1'

  return (
    <form className="grid sm:grid-cols-2 gap-3" onSubmit={e => {
      e.preventDefault()
      onSave({
        title: f.title, description: f.description, priority: f.priority,
        client_id: f.client_id ? Number(f.client_id) : null, category: f.category || null, assigned_to: f.assigned_to || null,
        frequency: f.frequency, weekday: Number(f.weekday), day_of_month: Number(f.day_of_month), month: Number(f.month)
      })
    }}>
      <label className="block sm:col-span-2"><span className="text-sm font-semibold">Titel van het ticket *</span>
        <input className={input} required maxLength={200} value={f.title} onChange={set('title')} placeholder="Bijv. Back-up controleren" />
      </label>
      <label className="block sm:col-span-2"><span className="text-sm font-semibold">Omschrijving / checklist</span>
        <textarea className={input} rows={3} maxLength={5000} value={f.description} onChange={set('description')} />
      </label>
      <label className="block"><span className="text-sm font-semibold">Hoe vaak</span>
        <select className={input} value={f.frequency} onChange={set('frequency')} aria-label="Hoe vaak">
          <option value="werkdag">Elke werkdag</option>
          <option value="wekelijks">Wekelijks</option>
          <option value="maandelijks">Maandelijks</option>
          <option value="jaarlijks">Jaarlijks</option>
        </select>
      </label>
      <div className="flex gap-2 items-end">
        {f.frequency === 'wekelijks' && (
          <label className="block flex-1"><span className="text-sm font-semibold">Op</span>
            <select className={input} value={f.weekday} onChange={set('weekday', true)} aria-label="Dag van de week">
              {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
            </select>
          </label>
        )}
        {(f.frequency === 'maandelijks' || f.frequency === 'jaarlijks') && (
          <label className="block w-24"><span className="text-sm font-semibold">Dag</span>
            <input type="number" min={1} max={31} className={input} value={f.day_of_month} onChange={set('day_of_month', true)} aria-label="Dag van de maand" />
          </label>
        )}
        {f.frequency === 'jaarlijks' && (
          <label className="block flex-1"><span className="text-sm font-semibold">Maand</span>
            <select className={input} value={f.month} onChange={set('month', true)} aria-label="Maand">
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </label>
        )}
      </div>
      <label className="block"><span className="text-sm font-semibold">Klant</span>
        <select className={input} value={f.client_id} onChange={set('client_id')} aria-label="Klant (taak)">
          <option value="">Geen klant</option>
          {clients.filter(c => c.active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="block"><span className="text-sm font-semibold">Toewijzen aan</span>
        <select className={input} value={f.assigned_to} onChange={set('assigned_to')} aria-label="Toewijzen aan (taak)">
          <option value="">Niemand</option>
          {users.filter(u => u.active).map(u => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
        </select>
      </label>
      <label className="block"><span className="text-sm font-semibold">Prioriteit</span>
        <select className={input} value={f.priority} onChange={set('priority')} aria-label="Prioriteit (taak)">
          {['Laag', 'Normaal', 'Hoog', 'Kritiek'].map(p => <option key={p}>{p}</option>)}
        </select>
      </label>
      <label className="block"><span className="text-sm font-semibold">Categorie</span>
        <select className={input} value={f.category} onChange={set('category')} aria-label="Categorie (taak)">
          <option value="">Geen</option>
          {categories.filter(c => c.active).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
      </label>
      <div className="sm:col-span-2 flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-bold cursor-pointer">Opslaan</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

export default function RecurringPage({ clients, categories, users, nameOf, onTicketsChanged, onOpenTicket }) {
  const [tasks, setTasks] = useState([])
  const [mode, setMode] = useState(null)
  const [message, setMessage] = useState(null)

  async function load() {
    const response = await apiFetch('/api/recurring')
    if (response.ok) setTasks(await response.json())
    else setMessage({ kind: 'error', text: await readError(response, 'Ophalen mislukt.') })
  }

  useEffect(() => { load() }, [])

  async function request(url, method, body, success) {
    setMessage(null)
    const response = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    if (!response.ok) { setMessage({ kind: 'error', text: await readError(response, 'Opslaan mislukt.') }); return null }
    const data = await response.json().catch(() => ({}))
    setMessage({ kind: 'ok', text: typeof success === 'function' ? success(data) : success })
    await load()
    return data
  }

  const clientName = id => clients.find(c => c.id === id)?.name
  const editing = mode?.edit ? tasks.find(t => t.id === mode.edit) : null

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        Elke ochtend vroeg maakt het systeem tickets aan voor de taken die aan de beurt zijn.
        Werkdagen slaan weekenden, feestdagen en vrije dagen over; de 31e wordt in kortere maanden de laatste dag.
      </p>
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={`p-3 rounded text-sm ${message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
          {message.text}
        </p>
      )}

      {(mode === 'new' || editing) && (
        <section className="bg-white rounded-xl shadow p-4">
          <h3 className="text-base font-semibold mb-4">{editing ? 'Taak bewerken' : 'Nieuwe terugkerende taak'}</h3>
          <TaskForm key={editing?.id || 'new'} initial={editing || {}} clients={clients} categories={categories} users={users}
            onCancel={() => setMode(null)}
            onSave={async form => {
              const ok = editing
                ? await request(`/api/recurring/${editing.id}`, 'PATCH', form, 'Taak bijgewerkt.')
                : await request('/api/recurring', 'POST', form, d => `Taak toegevoegd; eerste keer op ${formatDay(String(d.next_run).slice(0, 10))}.`)
              if (ok) setMode(null)
            }} />
        </section>
      )}

      <section className="bg-white rounded-xl shadow p-4">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-semibold">Terugkerende taken ({tasks.length})</h3>
          <button type="button" onClick={() => setMode('new')} className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-bold cursor-pointer">Nieuwe taak</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b">
                <th className="py-2 pr-3 font-medium">Taak</th>
                <th className="py-2 pr-3 font-medium">Schema</th>
                <th className="py-2 pr-3 font-medium">Volgende keer</th>
                <th className="py-2 pr-3 font-medium">Laatst</th>
                <th className="py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {tasks.map(t => (
                <tr key={t.id} className={`border-b last:border-0 align-top ${t.active ? '' : 'text-slate-400'}`}>
                  <td className="py-2 pr-3">
                    <span className="font-semibold">{t.title}</span>
                    <span className="block text-xs text-slate-500">
                      {[clientName(t.client_id), t.assigned_to && nameOf(t.assigned_to), t.priority].filter(Boolean).join(' · ')}
                    </span>
                  </td>
                  <td className="py-2 pr-3">{t.schedule}</td>
                  <td className="py-2 pr-3">{t.active ? formatDay(t.next_run) : 'Uitgeschakeld'}</td>
                  <td className="py-2 pr-3">{formatDay(t.last_run)}</td>
                  <td className="py-2 text-right whitespace-nowrap space-x-2">
                    <button type="button" className="border rounded-lg px-2 py-1 cursor-pointer"
                      onClick={async () => {
                        const d = await request('/api/recurring/run', 'POST', { id: t.id }, x => `Ticket #${x.ticket_id} aangemaakt.`)
                        if (d?.ticket_id) { onTicketsChanged(); onOpenTicket(d.ticket_id) }
                      }}>Nu uitvoeren</button>
                    <button type="button" className="border rounded-lg px-2 py-1 cursor-pointer" onClick={() => setMode({ edit: t.id })}>Bewerken</button>
                    <button type="button" className="border rounded-lg px-2 py-1 cursor-pointer"
                      onClick={() => request(`/api/recurring/${t.id}`, 'PATCH', { active: !t.active }, t.active ? 'Taak uitgeschakeld.' : 'Taak weer ingeschakeld.')}>
                      {t.active ? 'Uitschakelen' : 'Inschakelen'}
                    </button>
                    <button type="button" className="text-red-700 px-2 py-1 rounded hover:bg-red-50 cursor-pointer"
                      onClick={() => window.confirm(`Taak "${t.title}" verwijderen? Eerder aangemaakte tickets blijven bestaan.`) &&
                        request(`/api/recurring/${t.id}`, 'DELETE', null, 'Taak verwijderd.')}>×</button>
                  </td>
                </tr>
              ))}
              {!tasks.length && <tr><td colSpan={5} className="py-3 text-slate-500">Nog geen terugkerende taken.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
