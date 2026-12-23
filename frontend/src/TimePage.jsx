import { useEffect, useMemo, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import MonthReportButton from './MonthReportButton.jsx'
import { formatMinutes, decimalHours, monthRange, sumBy, timeToCsv, isoDate } from './time.js'

const GROUPS = [
  ['client', 'Per klant'],
  ['user', 'Per medewerker'],
  ['category', 'Per categorie']
]

export default function TimePage({ clients, users, nameOf, clientName, onOpenTicket }) {
  const [range, setRange] = useState(() => monthRange(0))
  const [preset, setPreset] = useState('deze')
  const [group, setGroup] = useState('client')
  const [clientFilter, setClientFilter] = useState('')
  const [onlyBillable, setOnlyBillable] = useState(false)
  const [entries, setEntries] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    apiFetch(`/api/time?from=${range.from}&to=${range.to}`)
      .then(async response => {
        if (!response.ok) throw new Error(await readError(response, 'Ophalen mislukt.'))
        const data = await response.json()
        if (!cancelled) { setEntries(data); setError('') }
      })
      .catch(err => { if (!cancelled) setError(err.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [range.from, range.to])

  function choosePreset(value) {
    setPreset(value)
    if (value === 'deze') setRange(monthRange(0))
    if (value === 'vorige') setRange(monthRange(-1))
    if (value === 'jaar') setRange({ from: `${new Date().getFullYear()}-01-01`, to: isoDate(new Date()) })
  }

  const visible = entries.filter(e =>
    (!clientFilter || String(e.client_id ?? '__geen__') === clientFilter) &&
    (!onlyBillable || e.billable))

  const groups = useMemo(() => sumBy(visible, e => {
    if (group === 'client') return e.client_id ? clientName(e.client_id) || 'Onbekende klant' : 'Geen klant'
    if (group === 'user') return nameOf(e.user_id) || 'Onbekend'
    return e.category || 'Geen categorie'
  }), [visible, group, clientName, nameOf])

  const total = visible.reduce((s, e) => s + e.minutes, 0)
  const billable = visible.filter(e => e.billable).reduce((s, e) => s + e.minutes, 0)

  function exportCsv() {
    const csv = timeToCsv(visible, { clientName, nameOf })
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const who = clientFilter && clientFilter !== '__geen__' ? `-${(clientName(Number(clientFilter)) || 'klant').replace(/[^\w-]+/g, '-')}` : ''
    link.href = url
    link.download = `uren${who}-${range.from}-tm-${range.to}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3 bg-white rounded-xl shadow p-4">
        <label className="flex flex-col text-xs text-slate-500 gap-1">
          Periode
          <select className="border rounded-md px-2.5 py-1.5 text-sm text-slate-800" value={preset} onChange={e => choosePreset(e.target.value)} aria-label="Periode">
            <option value="deze">Deze maand</option>
            <option value="vorige">Vorige maand</option>
            <option value="jaar">Dit jaar</option>
            <option value="eigen">Zelf kiezen</option>
          </select>
        </label>
        {preset === 'eigen' && (
          <>
            <input type="date" aria-label="Vanaf" className="border rounded-md px-2.5 py-1.5 text-sm" value={range.from}
              onChange={e => e.target.value && setRange({ ...range, from: e.target.value })} />
            <input type="date" aria-label="Tot en met" className="border rounded-md px-2.5 py-1.5 text-sm" value={range.to}
              onChange={e => e.target.value && setRange({ ...range, to: e.target.value })} />
          </>
        )}
        <label className="flex flex-col text-xs text-slate-500 gap-1">
          Klant
          <select className="border rounded-md px-2.5 py-1.5 text-sm text-slate-800" value={clientFilter} onChange={e => setClientFilter(e.target.value)} aria-label="Klant (uren)">
            <option value="">Alle klanten</option>
            <option value="__geen__">Zonder klant</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm pb-2 cursor-pointer">
          <input type="checkbox" checked={onlyBillable} onChange={e => setOnlyBillable(e.target.checked)} />
          Alleen factureerbaar
        </label>
        <button type="button" onClick={exportCsv} disabled={!visible.length}
          className="ml-auto border rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50 cursor-pointer">
          Exporteren ({visible.length})
        </button>
      </div>

      {error && <p role="alert" className="bg-red-100 text-red-800 p-3 rounded">{error}</p>}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl shadow p-4">
          <div className="text-sm text-slate-500">Totaal</div>
          <div className="text-3xl font-bold">{formatMinutes(total)}</div>
          <div className="text-xs text-slate-500">{decimalHours(total)} uur</div>
        </div>
        <div className="bg-white rounded-xl shadow p-4">
          <div className="text-sm text-slate-500">Factureerbaar</div>
          <div className="text-3xl font-bold">{formatMinutes(billable)}</div>
          <div className="text-xs text-slate-500">{decimalHours(billable)} uur</div>
        </div>
        <div className="bg-white rounded-xl shadow p-4">
          <div className="text-sm text-slate-500">Urenregels</div>
          <div className="text-3xl font-bold">{visible.length}</div>
          <div className="text-xs text-slate-500">{range.from} t/m {range.to}</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        <section className="lg:col-span-2 bg-white rounded-xl shadow p-4 h-fit">
          <div className="flex gap-2 mb-4" role="tablist" aria-label="Groeperen">
            {GROUPS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={group === id} onClick={() => setGroup(id)}
                className={`rounded-full px-3 py-1 text-sm cursor-pointer ${group === id ? 'bg-blue-600 text-white' : 'border'}`}>
                {label}
              </button>
            ))}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b">
                <th className="py-2 font-medium">{{ client: 'Klant', user: 'Medewerker', category: 'Categorie' }[group]}</th>
                <th className="py-2 font-medium text-right">Totaal</th>
                <th className="py-2 font-medium text-right">Factureerbaar</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(row => (
                <tr key={row.label} className="border-b last:border-0">
                  <td className="py-2">{row.label}</td>
                  <td className="py-2 text-right tabular-nums">{formatMinutes(row.minutes)}</td>
                  <td className="py-2 text-right tabular-nums">{formatMinutes(row.billable)}</td>
                </tr>
              ))}
              {!groups.length && (
                <tr><td colSpan={3} className="py-3 text-slate-500">{loading ? 'Laden...' : 'Geen uren in deze periode.'}</td></tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="lg:col-span-3 bg-white rounded-xl shadow p-4">
          <h3 className="font-bold text-lg mb-3">Urenregels</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="py-2 pr-3 font-medium">Datum</th>
                  <th className="py-2 pr-3 font-medium">Klant / ticket</th>
                  <th className="py-2 pr-3 font-medium">Wie</th>
                  <th className="py-2 pr-3 font-medium text-right">Tijd</th>
                </tr>
              </thead>
              <tbody>
                {[...visible].reverse().map(e => (
                  <tr key={e.id} className="border-b last:border-0 align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{e.work_date}</td>
                    <td className="py-2 pr-3">
                      <span className="font-semibold">{e.client_id ? clientName(e.client_id) : 'Geen klant'}</span>
                      <button type="button" onClick={() => onOpenTicket(e.ticket_id)} className="block text-left text-blue-700 hover:underline cursor-pointer">
                        #{e.ticket_id} {e.ticket_title}
                      </button>
                      {e.description && <span className="block text-slate-500">{e.description}</span>}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{nameOf(e.user_id)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">
                      {formatMinutes(e.minutes)}{!e.billable && <span className="block text-xs text-slate-500">intern</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {users.length === 0 && null}
      <div role="region" className="bg-white rounded-xl shadow p-4" aria-label="Maandoverzicht">
        <h3 className="font-bold mb-2">Maandoverzicht per klant (PDF)</h3>
        <MonthReportButton clients={clients} />
      </div>
    </div>
  )
}
