import { useCallback, useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatHours, dmy } from './projects.js'
import { Pencil, Trash2, Plus, Plane } from './icons.js'

const KINDS = ['Vakantie', 'Ziek', 'Vrij', 'Cursus', 'Anders']
const WEEKDAYS = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']
const KIND_TONE = { Vakantie: 'bg-sky-100 text-sky-800', Ziek: 'bg-red-100 text-red-800', Vrij: 'bg-slate-100 text-slate-700', Cursus: 'bg-violet-100 text-violet-800', Anders: 'bg-slate-100 text-slate-700' }
const input = 'border rounded-md px-2.5 py-1.5'

async function send(url, method, body) {
  const response = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
  return response.json().catch(() => ({}))
}

function useWorkload() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      const response = await apiFetch('/api/workload')
      if (!response.ok) throw new Error(await readError(response, 'Werkdruk ophalen mislukt.'))
      setData(await response.json())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])
  useEffect(() => { load() }, [load])
  return { data, error, load }
}

function periodText(a) {
  return a.start_date === a.end_date ? dmy(a.start_date) : `${dmy(a.start_date)} t/m ${dmy(a.end_date)}`
}

// Compacte versie op het dashboard.
export function WorkloadSummary({ onOpen }) {
  const { data } = useWorkload()
  if (!Array.isArray(data?.people) || !data.people.length) return null
  return (
    <section className="bg-white rounded-xl shadow p-4 mb-5" aria-label="Werkdruk deze week">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="text-[15px] font-semibold">Werkdruk deze week</h3>
        <button type="button" onClick={onOpen} className="text-sm text-blue-700 hover:underline cursor-pointer">Volledig overzicht</button>
      </div>
      <div className="overflow-x-auto">
      <table className="data-table w-full text-[13px]">
        <thead><tr><th>Collega</th><th className="text-right sm:w-20">Open</th><th className="text-right sm:w-20">Kritiek</th><th className="text-right sm:w-28"><span className="sm:hidden">SLA</span><span className="hidden sm:inline">SLA verlopen</span></th><th className="text-right sm:w-24">Uren</th></tr></thead>
        <tbody>
          {data.people.map(p => (
            <tr key={p.id}>
              <td>
                {p.name}
                {p.absent_today && <span className="ml-2 text-xs rounded px-1.5 py-0.5 bg-sky-100 text-sky-800">afwezig vandaag</span>}
              </td>
              <td className="text-right tabular-nums">{p.open}</td>
              <td className={`text-right tabular-nums ${p.critical ? 'text-red-700 font-medium' : 'text-slate-400'}`}>{p.critical}</td>
              <td className={`text-right tabular-nums ${p.overdue ? 'text-red-700 font-medium' : 'text-slate-400'}`}>{p.overdue}</td>
              <td className="text-right tabular-nums">{formatHours(p.minutes_week)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {data.unassigned > 0 && <p className="text-xs text-slate-500 mt-2">{data.unassigned} open {data.unassigned === 1 ? 'ticket is' : 'tickets zijn'} aan niemand toegewezen.</p>}
    </section>
  )
}

function AbsenceForm({ initial, user, users, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState({ user_id: user.id, start_date: '', end_date: '', kind: 'Vakantie', note: '', ...initial })
  const set = key => e => setForm(f => {
    const next = { ...f, [key]: e.target.value }
    if (key === 'start_date' && (!f.end_date || f.end_date < e.target.value)) next.end_date = e.target.value
    return next
  })
  return (
    <form aria-label={submitLabel === 'Toevoegen' ? 'Afwezigheid toevoegen' : 'Afwezigheid bewerken'}
      onSubmit={e => { e.preventDefault(); onSubmit(form) }}
      className="flex flex-wrap items-end gap-2 border rounded-md p-3 bg-slate-50">
      {user.role === 'beheerder' && !initial?.id && (
        <label className="text-sm"><span className="block text-slate-600">Collega</span>
          <select className={`${input} bg-white`} value={form.user_id} onChange={set('user_id')}>
            {users.filter(u => u.active && u.role !== 'medewerker').map(u => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
          </select>
        </label>
      )}
      <label className="text-sm"><span className="block text-slate-600">Van</span><input type="date" required className={`${input} bg-white`} value={form.start_date} onChange={set('start_date')} /></label>
      <label className="text-sm"><span className="block text-slate-600">Tot en met</span><input type="date" required className={`${input} bg-white`} value={form.end_date} onChange={set('end_date')} /></label>
      <label className="text-sm"><span className="block text-slate-600">Soort</span>
        <select className={`${input} bg-white`} value={form.kind} onChange={set('kind')}>{KINDS.map(k => <option key={k}>{k}</option>)}</select>
      </label>
      <label className="text-sm flex-1 min-w-40"><span className="block text-slate-600">Notitie</span><input className={`${input} bg-white w-full`} maxLength={200} value={form.note || ''} onChange={set('note')} /></label>
      <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">{submitLabel}</button>
      <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer bg-white">Annuleren</button>
    </form>
  )
}

function Absences({ user, users, nameOf, onChanged }) {
  const [items, setItems] = useState([])
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState(null)
  const load = useCallback(async () => {
    try {
      const response = await apiFetch('/api/absences')
      if (!response.ok) throw new Error(await readError(response, 'Afwezigheid ophalen mislukt.'))
      setItems(await response.json())
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }, [])
  useEffect(() => { load() }, [load])

  async function save(form) {
    const body = { start_date: form.start_date, end_date: form.end_date, kind: form.kind, note: form.note || null }
    try {
      if (editing === 'new') await send('/api/absences', 'POST', { ...body, user_id: form.user_id })
      else await send(`/api/absences/${editing}`, 'PATCH', body)
      setMessage({ ok: true, text: 'Afwezigheid opgeslagen.' })
      setEditing(null)
      load()
      onChanged()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  async function remove(a) {
    if (!window.confirm(`Afwezigheid ${periodText(a)} verwijderen?`)) return
    try {
      await send(`/api/absences/${a.id}`, 'DELETE')
      setMessage({ ok: true, text: 'Afwezigheid verwijderd.' })
      load()
      onChanged()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  const canEdit = a => a.user_id === user.id || user.role === 'beheerder'
  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Afwezigheid">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold">Afwezigheid komende 60 dagen</h3>
        {editing === null && (
          <button type="button" onClick={() => { setEditing('new'); setMessage(null) }} className="inline-flex items-center gap-1.5 border rounded-md px-2.5 py-1 text-sm cursor-pointer">
            <Plus size={13} aria-hidden="true" /> Afwezigheid toevoegen
          </button>
        )}
      </div>
      {message && <p role={message.ok ? 'status' : 'alert'} className={`text-sm mb-2 ${message.ok ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>}
      {editing === 'new' && <div className="mb-3"><AbsenceForm user={user} users={users} submitLabel="Toevoegen" onSubmit={save} onCancel={() => setEditing(null)} /></div>}
      {!items.length && editing !== 'new' && <p className="text-sm text-slate-500">Niemand is de komende 60 dagen afwezig.</p>}
      <ul className="divide-y border rounded-md empty:hidden">
        {items.map(a => editing === a.id ? (
          <li key={a.id} className="p-2"><AbsenceForm initial={a} user={user} users={users} submitLabel="Opslaan" onSubmit={save} onCancel={() => setEditing(null)} /></li>
        ) : (
          <li key={a.id} className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium w-36">{nameOf(a.user_id)}</span>
              <span className={`text-xs rounded px-1.5 py-0.5 ${KIND_TONE[a.kind]}`}>{a.kind}</span>
              <span className="tabular-nums">{periodText(a)}</span>
              {a.note && <span className="text-slate-500">{a.note}</span>}
            </div>
            {canEdit(a) && (
              <div className="flex gap-1 shrink-0">
                <button type="button" onClick={() => setEditing(a.id)} aria-label={`Afwezigheid ${periodText(a)} bewerken`} className="rounded-md px-2 py-1 hover:bg-slate-100 cursor-pointer"><Pencil size={14} aria-hidden="true" /></button>
                <button type="button" onClick={() => remove(a)} aria-label={`Afwezigheid ${periodText(a)} verwijderen`} className="text-red-700 rounded-md px-2 py-1 hover:bg-red-50 cursor-pointer"><Trash2 size={14} aria-hidden="true" /></button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function WorkloadPage({ user, users, nameOf }) {
  const { data, error, load } = useWorkload()
  const max = data ? Math.max(480, ...data.people.flatMap(p => p.minutes_per_day)) : 480

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <section className="bg-white rounded-xl shadow p-4" aria-label="Werkdruk per collega">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h3 className="text-[15px] font-semibold">Werkdruk per collega</h3>
          {data && <p className="text-sm text-slate-500">Week van {dmy(data.week.from)} t/m {dmy(data.week.to)}{data.unassigned ? ` · ${data.unassigned} open tickets niet toegewezen` : ''}</p>}
        </div>
        {data && (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-[13px] min-w-[760px]">
              <thead>
                <tr>
                  <th>Collega</th><th className="text-right w-16">Open</th><th className="text-right w-16">Kritiek</th><th className="text-right w-24">SLA verlopen</th>
                  <th className="w-72">Uren per dag</th><th className="text-right w-24">Deze week</th><th className="text-right w-24">Vorige week</th>
                </tr>
              </thead>
              <tbody>
                {data.people.map(p => (
                  <tr key={p.id} data-workload-row>
                    <td>
                      <div className="font-medium">{p.name}</div>
                      {p.absences.length > 0 && (
                        <div className="text-xs text-sky-800 flex items-center gap-1"><Plane size={11} aria-hidden="true" />{p.absences.map(a => `${a.kind.toLowerCase()} ${periodText(a)}`).join(', ')}</div>
                      )}
                    </td>
                    <td className="text-right tabular-nums">{p.open}</td>
                    <td className={`text-right tabular-nums ${p.critical ? 'text-red-700 font-medium' : 'text-slate-400'}`}>{p.critical}</td>
                    <td className={`text-right tabular-nums ${p.overdue ? 'text-red-700 font-medium' : 'text-slate-400'}`}>{p.overdue}</td>
                    <td>
                      <div className="flex items-end gap-1 h-10" aria-label={`Uren per dag ${p.name}`}>
                        {p.minutes_per_day.map((m, i) => {
                          const d = data.week.days[i]
                          const absent = p.absent_days.includes(d)
                          return (
                            <div key={d} className="flex-1 flex flex-col items-center gap-0.5" title={`${WEEKDAYS[i]} ${dmy(d)}: ${formatHours(m)}${absent ? ' (afwezig)' : ''}`}>
                              <div className={`w-full rounded-sm ${absent ? 'bg-sky-100' : 'bg-slate-100'} relative h-7 overflow-hidden`}>
                                {m > 0 && <div className="absolute bottom-0 left-0 right-0 bg-blue-600" style={{ height: `${Math.max(8, (m / max) * 100)}%` }} />}
                              </div>
                              <span className={`text-[10px] leading-none ${d === data.today ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{WEEKDAYS[i]}</span>
                            </div>
                          )
                        })}
                      </div>
                    </td>
                    <td className="text-right tabular-nums font-medium">{formatHours(p.minutes_week)}</td>
                    <td className="text-right tabular-nums text-slate-500">{formatHours(p.minutes_last_week)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-slate-500 mt-2">Lichtblauwe dagen: afwezig. Open, kritiek en SLA verlopen tellen tickets die aan de collega zijn toegewezen.</p>
          </div>
        )}
      </section>
      <Absences user={user} users={users} nameOf={nameOf} onChanged={load} />
    </div>
  )
}
