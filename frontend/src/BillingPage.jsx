import { Fragment, useCallback, useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatHours } from './projects.js'
import { SkeletonLines } from './Skeleton.jsx'
import { billingCsv, euro, monthLabel, previousMonth, slug } from './billing.js'
import { ChevronRight, Download, CheckSquare } from './icons.js'

function download(name, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function InvoiceForm({ client, onSubmit, onCancel }) {
  const [ref, setRef] = useState('')
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(ref) }} className="flex flex-wrap items-center gap-2" aria-label={`Factureren ${client.client_name}`}>
      <input className="border rounded-md px-2.5 py-1 text-sm w-40" aria-label="Factuurnummer" placeholder="Factuurnummer (optioneel)" maxLength={60} value={ref} onChange={e => setRef(e.target.value)} autoFocus />
      <button className="bg-blue-600 text-white rounded-md px-2.5 py-1 text-sm font-semibold cursor-pointer">Markeren als gefactureerd</button>
      <button type="button" onClick={onCancel} className="border rounded-md px-2.5 py-1 text-sm cursor-pointer">Annuleren</button>
    </form>
  )
}

export default function BillingPage({ user }) {
  const isAdmin = user.role === 'beheerder'
  const [month, setMonth] = useState(previousMonth())
  const [data, setData] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const [open, setOpen] = useState(null)
  const [invoicing, setInvoicing] = useState(null)
  const [message, setMessage] = useState(null)

  const load = useCallback(async () => {
    try {
      const response = await apiFetch(`/api/billing?month=${month}`)
      if (!response.ok) throw new Error(await readError(response, 'Facturatie ophalen mislukt.'))
      setData(await response.json())
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }, [month])
  useEffect(() => { setData(null); load() }, [load])

  async function invoice(body, text) {
    try {
      const response = await apiFetch('/api/billing/invoice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
      const result = await response.json()
      setMessage({ ok: true, text: text || result.message })
      setInvoicing(null)
      load()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  const clients = data ? data.clients.filter(c => showAll || c.open_lines > 0) : []
  const openLines = data ? data.lines.filter(l => !l.invoiced_at) : []
  const totalOpen = data ? data.clients.reduce((t, c) => t + c.open_amount, 0) : 0
  const openMinutes = data ? data.clients.reduce((t, c) => t + c.open_minutes, 0) : 0

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-xl shadow p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm"><span className="block text-slate-600">Maand</span>
              <input type="month" className="border rounded-md px-2.5 py-1.5" aria-label="Maand" value={month} onChange={e => e.target.value && setMonth(e.target.value)} />
            </label>
            <label className="text-sm flex items-center gap-2 pb-2">
              <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} /> Ook volledig gefactureerde klanten
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-500">Nog te factureren in {monthLabel(month)}</div>
              <div className="text-lg font-semibold tabular-nums">{euro(Math.round(totalOpen * 100) / 100)} <span className="text-sm font-normal text-slate-500">· {formatHours(openMinutes)}</span></div>
            </div>
            <button type="button" disabled={!openLines.length} onClick={() => download(`facturatie-${month}.csv`, billingCsv(openLines))}
              className="inline-flex items-center gap-1.5 border rounded-md px-3 py-1.5 text-sm font-medium cursor-pointer disabled:opacity-50 disabled:cursor-default">
              <Download size={14} aria-hidden="true" /> Open regels exporteren ({openLines.length})
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-500 mt-3">
          Alleen factureerbare uren. Het tarief komt uit het contract dat op die dag gold. Uren op een strippenkaart gaan van de kaart af en hebben geen bedrag.
          Gefactureerde uren zijn op slot; {isAdmin ? 'je kunt ze hier terugzetten.' : 'een beheerder kan ze terugzetten.'}
        </p>
      </section>

      {message && <p role={message.ok ? 'status' : 'alert'} className={`text-sm ${message.ok ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>}

      <section className="bg-white rounded-xl shadow p-4">
        {!data ? <SkeletonLines rows={3} label="Facturatie laden" /> : clients.length ? (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-[13px]">
              <thead>
                <tr><th>Klant</th><th className="w-36">Afrekenwijze</th><th className="w-28 text-right">Open uren</th><th className="w-32 text-right">Open bedrag</th><th className="w-28">Status</th><th className="w-px"><span className="sr-only">Acties</span></th></tr>
              </thead>
              <tbody>
                {clients.map(c => {
                  const key = c.client_id ?? 0
                  const lines = data.lines.filter(l => (l.client_id ?? 0) === key)
                  const status = c.open_lines === 0 ? 'Gefactureerd' : c.open_lines === c.lines ? 'Open' : 'Deels'
                  return (
                    <Fragment key={key}>
                      <tr data-billing-row>
                        <td>
                          <button type="button" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key} className="inline-flex items-center gap-1.5 font-medium cursor-pointer hover:underline text-left">
                            <ChevronRight size={14} aria-hidden="true" className={`transition-transform ${open === key ? 'rotate-90' : ''}`} />{c.client_name}
                          </button>
                          <div className="text-xs text-slate-500 ml-5">{c.client_number ? `${c.client_number} · ` : ''}{c.lines} regels, {formatHours(c.minutes)} totaal</div>
                        </td>
                        <td className="text-sm">{c.methods.join(', ')}</td>
                        <td className="text-right tabular-nums text-sm">{formatHours(c.open_minutes)}</td>
                        <td className="text-right tabular-nums text-sm font-medium">
                          {c.open_amount ? euro(c.open_amount) : '–'}
                          {c.unpriced_minutes > 0 && c.methods.includes('Geen contract') && <div className="text-xs font-normal text-amber-700">zonder tarief</div>}
                        </td>
                        <td>
                          <span className={`text-xs rounded px-1.5 py-0.5 font-medium ${status === 'Gefactureerd' ? 'bg-green-100 text-green-800' : status === 'Deels' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>{status}</span>
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button type="button" aria-label={`CSV ${c.client_name}`} onClick={() => download(`facturatie-${month}-${slug(c.client_name)}.csv`, billingCsv(lines.filter(l => showAll || !l.invoiced_at)))}
                              className="inline-flex items-center gap-1 border rounded-md px-2 py-1 text-sm cursor-pointer"><Download size={13} aria-hidden="true" /> CSV</button>
                            {isAdmin && c.open_lines > 0 && invoicing !== key && (
                              <button type="button" onClick={() => setInvoicing(key)} className="inline-flex items-center gap-1 border rounded-md px-2 py-1 text-sm cursor-pointer">
                                <CheckSquare size={13} aria-hidden="true" /> Gefactureerd
                              </button>
                            )}
                            {isAdmin && c.open_lines < c.lines && (
                              <button type="button" onClick={() => window.confirm(`Alle gefactureerde uren van ${c.client_name} in ${monthLabel(month)} terugzetten naar open?`) &&
                                invoice({ month, client_id: c.client_id, undo: true }, `Uren van ${c.client_name} teruggezet naar open.`)}
                                className="text-sm text-slate-600 hover:underline px-1 cursor-pointer">Terugzetten</button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {invoicing === key && (
                        <tr><td colSpan={6} className="bg-slate-50">
                          <InvoiceForm client={c} onCancel={() => setInvoicing(null)}
                            onSubmit={ref => invoice({ month, client_id: c.client_id, invoice_ref: ref || null }, `${c.client_name}: ${c.open_lines} regels gemarkeerd als gefactureerd.`)} />
                        </td></tr>
                      )}
                      {open === key && (
                        <tr><td colSpan={6} className="bg-slate-50 p-0">
                          <table className="w-full text-sm">
                            <tbody>
                              {lines.map(l => (
                                <tr key={l.id} className={`border-t border-slate-200 ${l.invoiced_at ? 'text-slate-500' : ''}`}>
                                  <td className="px-3 py-1.5 w-28 whitespace-nowrap tabular-nums">{l.work_date.split('-').reverse().join('-')}</td>
                                  <td className="px-3 py-1.5"><span className="text-slate-400">#{l.ticket_id}</span> {l.ticket_title}{l.description ? <span className="text-slate-500"> – {l.description}</span> : null}</td>
                                  <td className="px-3 py-1.5 w-28">{l.user_name}</td>
                                  <td className="px-3 py-1.5 w-20 text-right tabular-nums">{formatHours(l.minutes)}</td>
                                  <td className="px-3 py-1.5 w-24 text-right tabular-nums">{l.amount !== null ? euro(l.amount) : <span className="text-xs">{l.method}</span>}</td>
                                  <td className="px-3 py-1.5 w-36 text-xs">{l.invoiced_at ? `Gefactureerd${l.invoice_ref ? ` (${l.invoice_ref})` : ''}` : 'Open'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td></tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            {data.lines.length ? `Alle factureerbare uren van ${monthLabel(month)} zijn gefactureerd.` : `Geen factureerbare uren in ${monthLabel(month)}.`}
          </p>
        )}
      </section>
    </div>
  )
}
