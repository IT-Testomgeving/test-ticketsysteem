import { useState } from 'react'
import {
  CONTRACT_TYPES, PRIORITY_ORDER, WEEKDAYS, todayISO, contractState, describeHours,
  formatMinutes, minutesToClock, clockToMinutes, euro
} from './contracts.js'

const input = 'w-full border rounded-md px-2.5 py-1.5 mt-1'

// Uren (decimaal, bijv. 0.5) <-> minuten voor de tijdenvelden.
const toHours = m => (m ? String(Math.round((m / 60) * 100) / 100) : '')
function hoursToMinutes(value) {
  if (value === '' || value === null || value === undefined) return null
  const n = Number(String(value).replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 60) : NaN
}

function emptyForm() {
  return {
    name: '', type: 'Beheercontract', start_date: todayISO(), end_date: '', hourly_rate: '',
    hours: 'kantoor', work_start: '08:00', work_end: '18:00', work_days: [1, 2, 3, 4, 5], holidays_off: true,
    response: {}, resolve: {}, notes: ''
  }
}

function formFrom(c) {
  return {
    name: c.name, type: c.type, start_date: c.start_date, end_date: c.end_date || '',
    hourly_rate: c.hourly_rate ?? '',
    hours: c.hours,
    work_start: c.work_start !== null && c.work_start !== undefined ? minutesToClock(c.work_start) : '08:00',
    work_end: c.work_end !== null && c.work_end !== undefined ? minutesToClock(c.work_end) : '18:00',
    work_days: c.work_days || [1, 2, 3, 4, 5],
    holidays_off: c.holidays_off ?? true,
    response: Object.fromEntries(Object.entries(c.response_minutes || {}).map(([k, v]) => [k, toHours(v)])),
    resolve: Object.fromEntries(Object.entries(c.resolve_minutes || {}).map(([k, v]) => [k, toHours(v)])),
    notes: c.notes || ''
  }
}

// Formulier -> API-body, of { error }.
function toBody(f) {
  const times = {}
  for (const [key, label] of [['response', 'reactietijd'], ['resolve', 'oplostijd']]) {
    times[key] = {}
    for (const p of PRIORITY_ORDER) {
      const m = hoursToMinutes(f[key][p])
      if (Number.isNaN(m)) return { error: `Ongeldige ${label} bij ${p}` }
      if (m) times[key][p] = m
    }
  }
  const body = {
    name: f.name, type: f.type, start_date: f.start_date, end_date: f.end_date || null,
    hourly_rate: f.hourly_rate === '' ? null : String(f.hourly_rate).replace(',', '.'),
    hours: f.hours, response_minutes: times.response, resolve_minutes: times.resolve, notes: f.notes
  }
  if (f.hours === 'aangepast') {
    const start = clockToMinutes(f.work_start)
    const end = clockToMinutes(f.work_end)
    if (start === null || end === null) return { error: 'Vul de werktijden in als uu:mm' }
    Object.assign(body, { work_start: start, work_end: end, work_days: f.work_days, holidays_off: f.holidays_off })
  }
  return { body }
}

function ContractForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState(null)
  const set = key => e => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const setTime = (key, p) => e => setForm({ ...form, [key]: { ...form[key], [p]: e.target.value } })
  const toggleDay = d => setForm({
    ...form,
    work_days: form.work_days.includes(d) ? form.work_days.filter(x => x !== d) : [...form.work_days, d].sort()
  })

  return (
    <form
      onSubmit={async e => {
        e.preventDefault()
        const result = toBody(form)
        if (result.error) return setError(result.error)
        setError(null)
        await onSubmit(result.body)
      }}
      className="grid sm:grid-cols-2 gap-3 border rounded-lg p-4 bg-slate-50"
      aria-label="Contract"
    >
      <label className="block sm:col-span-2"><span className="text-sm font-semibold">Naam *</span>
        <input className={input} required maxLength={120} value={form.name} onChange={set('name')} placeholder="Bijv. Beheercontract 2027" />
      </label>
      <label className="block"><span className="text-sm font-semibold">Type</span>
        <select className={input} value={form.type} onChange={set('type')}>
          {CONTRACT_TYPES.map(t => <option key={t}>{t}</option>)}
        </select>
      </label>
      <label className="block"><span className="text-sm font-semibold">Uurtarief (€, excl. btw)</span>
        <input className={input} inputMode="decimal" value={form.hourly_rate} onChange={set('hourly_rate')} placeholder="Bijv. 85" />
      </label>
      <label className="block"><span className="text-sm font-semibold">Startdatum *</span>
        <input type="date" className={input} required value={form.start_date} onChange={set('start_date')} />
      </label>
      <label className="block"><span className="text-sm font-semibold">Einddatum</span>
        <input type="date" className={input} value={form.end_date} onChange={set('end_date')} />
      </label>

      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-semibold">Werktijden voor de SLA</legend>
        <div className="flex flex-wrap gap-4 mt-1 text-sm">
          {[['kantoor', 'Kantoortijden (ma-vr 8:30-17:00)'], ['24/7', '24/7'], ['aangepast', 'Aangepast']].map(([value, label]) => (
            <label key={value} className="flex items-center gap-1 cursor-pointer">
              <input type="radio" name="hours" value={value} checked={form.hours === value} onChange={set('hours')} /> {label}
            </label>
          ))}
        </div>
        {form.hours === 'aangepast' && (
          <div className="mt-2 flex flex-wrap items-end gap-3 text-sm">
            <label>Van <input aria-label="Werktijd van" type="time" className="border rounded p-1" value={form.work_start} onChange={set('work_start')} /></label>
            <label>Tot <input aria-label="Werktijd tot" type="time" className="border rounded p-1" value={form.work_end} onChange={set('work_end')} /></label>
            <span className="flex gap-1">
              {WEEKDAYS.map((d, i) => (
                <label key={d} className={`border rounded px-2 py-1 cursor-pointer ${form.work_days.includes(i + 1) ? 'bg-blue-600 text-white' : 'bg-white'}`}>
                  <input type="checkbox" className="sr-only" checked={form.work_days.includes(i + 1)} onChange={() => toggleDay(i + 1)} />{d}
                </label>
              ))}
            </span>
            <label className="flex items-center gap-1"><input type="checkbox" checked={form.holidays_off} onChange={set('holidays_off')} /> Feestdagen en vrije dagen tellen niet mee</label>
          </div>
        )}
      </fieldset>

      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-semibold">Reactie- en oplostijden in uren (leeg = standaard)</legend>
        <table className="text-sm mt-1">
          <thead><tr className="text-left text-slate-500"><th className="pr-3 font-normal">Prioriteit</th><th className="pr-3 font-normal">Reactie binnen</th><th className="font-normal">Oplossen binnen</th></tr></thead>
          <tbody>
            {PRIORITY_ORDER.map(p => (
              <tr key={p}>
                <td className="pr-3 py-1 font-semibold">{p}</td>
                <td className="pr-3 py-1"><input aria-label={`Reactietijd ${p}`} inputMode="decimal" className="border rounded p-1 w-24" value={form.response[p] || ''} onChange={setTime('response', p)} /></td>
                <td className="py-1"><input aria-label={`Oplostijd ${p}`} inputMode="decimal" className="border rounded p-1 w-24" value={form.resolve[p] || ''} onChange={setTime('resolve', p)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-slate-500 mt-1">Uren tellen binnen de werktijden hierboven. 0,5 = een half uur.</p>
      </fieldset>

      <label className="block sm:col-span-2"><span className="text-sm font-semibold">Notities</span>
        <textarea className={input} rows={2} maxLength={2000} value={form.notes} onChange={set('notes')} />
      </label>
      {error && <p role="alert" className="sm:col-span-2 text-sm text-red-700">{error}</p>}
      <div className="sm:col-span-2 flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-bold cursor-pointer">{submitLabel}</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

const STATE_TONE = { Actief: 'bg-green-100 text-green-800', Toekomstig: 'bg-sky-100 text-sky-900', Afgelopen: 'bg-slate-200 text-slate-600' }

export default function ContractsSection({ client, isAdmin, request }) {
  const [editing, setEditing] = useState(null) // null | 'new' | contract-id
  const contracts = client.contracts || []

  async function save(body) {
    const ok = editing === 'new'
      ? await request(`/api/clients/${client.id}/contracts`, 'POST', body, `Contract "${body.name.trim()}" toegevoegd.`)
      : await request(`/api/contracts/${editing}`, 'PATCH', body, 'Contract bijgewerkt.')
    if (ok) setEditing(null)
  }

  return (
    <section className="bg-white rounded-xl shadow p-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold">Contracten ({contracts.length})</h3>
        {isAdmin && editing === null && (
          <button type="button" onClick={() => setEditing('new')} className="border rounded-md px-2.5 py-1 text-sm font-semibold cursor-pointer">
            Contract toevoegen
          </button>
        )}
      </div>

      {editing === 'new' && (
        <div className="mb-4"><ContractForm initial={emptyForm()} submitLabel="Contract opslaan" onSubmit={save} onCancel={() => setEditing(null)} /></div>
      )}

      {contracts.length === 0 && editing !== 'new' && (
        <p className="text-sm text-slate-500">
          Geen contract: tickets voor deze klant gebruiken de standaard-SLA (kantoortijden).
          {!isAdmin && ' Alleen beheerders kunnen contracten toevoegen.'}
        </p>
      )}

      <ul className="space-y-3">
        {contracts.map(c => editing === c.id ? (
          <li key={c.id}><ContractForm initial={formFrom(c)} submitLabel="Opslaan" onSubmit={save} onCancel={() => setEditing(null)} /></li>
        ) : (
          <li key={c.id} className="border rounded-md px-3 py-2 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="font-bold text-base">{c.name}</span>
                <span className={`ml-2 text-xs font-semibold rounded-full px-2 py-0.5 ${STATE_TONE[contractState(c)]}`}>{contractState(c)}</span>
                <div className="text-slate-600">
                  {c.type} · {c.start_date.split('-').reverse().join('-')} t/m {c.end_date ? c.end_date.split('-').reverse().join('-') : 'onbepaalde tijd'}
                  {c.hourly_rate !== null && ` · ${euro(c.hourly_rate)} per uur`}
                </div>
                <div className="text-slate-600">Werktijden: {describeHours(c)}</div>
              </div>
              {isAdmin && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditing(c.id)} className="border rounded-md px-2.5 py-1 cursor-pointer">Bewerken</button>
                  <button
                    type="button"
                    onClick={() => window.confirm(`Contract "${c.name}" verwijderen? Open tickets krijgen opnieuw berekende deadlines.`) &&
                      request(`/api/contracts/${c.id}`, 'DELETE', null, `Contract "${c.name}" verwijderd.`)}
                    className="text-red-700 rounded-md px-2.5 py-1 hover:bg-red-50 cursor-pointer"
                  >Verwijderen</button>
                </div>
              )}
            </div>
            {(Object.keys(c.response_minutes).length > 0 || Object.keys(c.resolve_minutes).length > 0) && (
              <table className="mt-2 text-xs">
                <thead><tr className="text-slate-500 text-left"><th className="pr-3 font-normal"></th><th className="pr-3 font-normal">Reactie</th><th className="font-normal">Oplossen</th></tr></thead>
                <tbody>
                  {PRIORITY_ORDER.filter(p => c.response_minutes[p] || c.resolve_minutes[p]).map(p => (
                    <tr key={p}><td className="pr-3 font-semibold">{p}</td><td className="pr-3">{formatMinutes(c.response_minutes[p] ?? null)}</td><td>{c.resolve_minutes[p] ? formatMinutes(c.resolve_minutes[p]) : 'standaard'}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {c.notes && <p className="mt-2 whitespace-pre-wrap text-slate-700">{c.notes}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
