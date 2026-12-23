import { useCallback, useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { daysBadge, daysUntil, dmy, sslDate } from './expiry.js'
import { formatDate } from './format.js'

function Badge({ date, error }) {
  const b = daysBadge(daysUntil(date), error)
  return b && <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${b.tone}`}>{b.text}</span>
}

function useClientList(path) {
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      const response = await apiFetch(path)
      if (!response.ok) throw new Error(await readError(response, 'Ophalen mislukt.'))
      setItems(await response.json())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [path])
  useEffect(() => { load() }, [load])
  return { items, error, load }
}

async function send(url, method, body) {
  const response = await apiFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
  return response.json().catch(() => ({}))
}

const input = 'border rounded-lg p-2'
const EMPTY_LICENSE = { product: '', supplier: '', quantity: '', expires_on: '', auto_renew: false, notes: '' }

function LicenseForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({ ...EMPTY_LICENSE, ...initial })
  const set = key => e => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(form) }} className="grid sm:grid-cols-4 gap-2 border rounded-md px-3 py-2 bg-slate-50" aria-label="Licentie">
      <input className={`${input} sm:col-span-2`} aria-label="Product" placeholder="Product *, bijv. Microsoft 365 Business" required maxLength={120} value={form.product} onChange={set('product')} />
      <input className={input} aria-label="Leverancier" placeholder="Leverancier" maxLength={120} value={form.supplier || ''} onChange={set('supplier')} />
      <input className={input} aria-label="Aantal" placeholder="Aantal" inputMode="numeric" value={form.quantity ?? ''} onChange={set('quantity')} />
      <label className="text-sm">Verloopt op <input className={input} type="date" aria-label="Verloopdatum licentie" value={form.expires_on || ''} onChange={set('expires_on')} /></label>
      <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.auto_renew} onChange={set('auto_renew')} /> Verlengt automatisch</label>
      <input className={`${input} sm:col-span-2`} aria-label="Notitie licentie" placeholder="Notitie" maxLength={1000} value={form.notes || ''} onChange={set('notes')} />
      <div className="sm:col-span-4 flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-2.5 py-1 font-semibold cursor-pointer">{submitLabel}</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-2.5 py-1 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

export function LicensesSection({ clientId }) {
  const { items, error, load } = useClientList(`/api/clients/${clientId}/licenses`)
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState(null)

  async function save(form) {
    const body = { ...form, quantity: form.quantity === '' ? null : form.quantity, expires_on: form.expires_on || null }
    try {
      if (editing === 'new') await send(`/api/clients/${clientId}/licenses`, 'POST', body)
      else await send(`/api/licenses/${editing}`, 'PATCH', body)
      setMessage({ kind: 'ok', text: editing === 'new' ? `Licentie "${form.product.trim()}" toegevoegd.` : 'Licentie bijgewerkt.' })
      setEditing(null)
      load()
    } catch (err) {
      setMessage({ kind: 'error', text: err.message })
    }
  }

  async function remove(l) {
    if (!window.confirm(`Licentie "${l.product}" verwijderen?`)) return
    try {
      await send(`/api/licenses/${l.id}`, 'DELETE')
      setMessage({ kind: 'ok', text: `Licentie "${l.product}" verwijderd.` })
      load()
    } catch (err) {
      setMessage({ kind: 'error', text: err.message })
    }
  }

  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Licenties en abonnementen">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold">Licenties & abonnementen ({items.length})</h3>
        {editing === null && <button type="button" onClick={() => setEditing('new')} className="border rounded-md px-2.5 py-1 text-sm font-semibold cursor-pointer">Licentie toevoegen</button>}
      </div>
      {(error || message) && (
        <p role={error || message.kind === 'error' ? 'alert' : 'status'} className={`text-sm mb-2 ${error || message.kind === 'error' ? 'text-red-700' : 'text-green-700'}`}>{error || message.text}</p>
      )}
      {editing === 'new' && <div className="mb-3"><LicenseForm initial={EMPTY_LICENSE} submitLabel="Toevoegen" onSubmit={save} onCancel={() => setEditing(null)} /></div>}
      {items.length === 0 && editing !== 'new' && <p className="text-sm text-slate-500">Nog geen licenties of abonnementen.</p>}
      <ul className="divide-y border rounded-lg empty:hidden">
        {items.map(l => editing === l.id ? (
          <li key={l.id} className="p-2"><LicenseForm initial={l} submitLabel="Opslaan" onSubmit={save} onCancel={() => setEditing(null)} /></li>
        ) : (
          <li key={l.id} className="p-3 flex flex-wrap items-start justify-between gap-3 text-sm">
            <div>
              <div className="font-semibold">{l.product}{l.quantity ? ` · ${l.quantity}x` : ''}</div>
              <div className="text-slate-600">
                {l.supplier ? `${l.supplier} · ` : ''}{l.expires_on ? `verloopt op ${dmy(l.expires_on)}` : 'geen verloopdatum'}
                {l.auto_renew ? ' · verlengt automatisch' : ''}
              </div>
              {l.notes && <div className="text-slate-500">{l.notes}</div>}
            </div>
            <div className="flex items-center gap-2">
              <Badge date={l.expires_on} />
              <button type="button" onClick={() => setEditing(l.id)} className="border rounded-md px-2.5 py-1 cursor-pointer">Bewerken</button>
              <button type="button" onClick={() => remove(l)} className="text-red-700 rounded-md px-2.5 py-1 hover:bg-red-50 cursor-pointer">Verwijderen</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

const EMPTY_DOMAIN = { domain: '', registrar: '', dns_host: '', expires_on: '', ssl_check: true, notes: '' }

function DomainForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({ ...EMPTY_DOMAIN, ...initial })
  const set = key => e => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(form) }} className="grid sm:grid-cols-4 gap-2 border rounded-md px-3 py-2 bg-slate-50" aria-label="Domein">
      <input className={`${input} sm:col-span-2`} aria-label="Domeinnaam" placeholder="Domein *, bijv. voorbeeld.nl" required maxLength={253} value={form.domain} onChange={set('domain')} />
      <input className={input} aria-label="Registrar" placeholder="Registrar" maxLength={120} value={form.registrar || ''} onChange={set('registrar')} />
      <input className={input} aria-label="DNS bij" placeholder="DNS bij" maxLength={120} value={form.dns_host || ''} onChange={set('dns_host')} />
      <label className="text-sm">Domein verloopt op <input className={input} type="date" aria-label="Verloopdatum domein" value={form.expires_on || ''} onChange={set('expires_on')} /></label>
      <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.ssl_check} onChange={set('ssl_check')} /> SSL dagelijks controleren</label>
      <input className={`${input} sm:col-span-2`} aria-label="Notitie domein" placeholder="Notitie" maxLength={1000} value={form.notes || ''} onChange={set('notes')} />
      <div className="sm:col-span-4 flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-2.5 py-1 font-semibold cursor-pointer">{submitLabel}</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-2.5 py-1 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

export function DomainsSection({ clientId }) {
  const { items, error, load } = useClientList(`/api/clients/${clientId}/domains`)
  const [editing, setEditing] = useState(null)
  const [checking, setChecking] = useState(null)
  const [message, setMessage] = useState(null)

  async function act(fn, success) {
    try {
      await fn()
      setMessage({ kind: 'ok', text: success })
      load()
      return true
    } catch (err) {
      setMessage({ kind: 'error', text: err.message })
      return false
    }
  }

  async function save(form) {
    const body = { ...form, expires_on: form.expires_on || null }
    const ok = await act(
      () => (editing === 'new' ? send(`/api/clients/${clientId}/domains`, 'POST', body) : send(`/api/domains/${editing}`, 'PATCH', body)),
      editing === 'new' ? `Domein ${form.domain.trim()} toegevoegd.` : 'Domein bijgewerkt.'
    )
    if (ok) setEditing(null)
  }

  async function check(d) {
    setChecking(d.id)
    await act(() => send(`/api/domains/${d.id}/check`, 'POST'), `SSL van ${d.domain} gecontroleerd.`)
    setChecking(null)
  }

  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Domeinen en SSL">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold">Domeinen & SSL ({items.length})</h3>
        {editing === null && <button type="button" onClick={() => setEditing('new')} className="border rounded-md px-2.5 py-1 text-sm font-semibold cursor-pointer">Domein toevoegen</button>}
      </div>
      {(error || message) && (
        <p role={error || message.kind === 'error' ? 'alert' : 'status'} className={`text-sm mb-2 ${error || message.kind === 'error' ? 'text-red-700' : 'text-green-700'}`}>{error || message.text}</p>
      )}
      {editing === 'new' && <div className="mb-3"><DomainForm initial={EMPTY_DOMAIN} submitLabel="Toevoegen" onSubmit={save} onCancel={() => setEditing(null)} /></div>}
      {items.length === 0 && editing !== 'new' && <p className="text-sm text-slate-500">Nog geen domeinen. Het systeem controleert het SSL-certificaat van elk domein dagelijks.</p>}
      <ul className="divide-y border rounded-lg empty:hidden">
        {items.map(d => editing === d.id ? (
          <li key={d.id} className="p-2"><DomainForm initial={d} submitLabel="Opslaan" onSubmit={save} onCancel={() => setEditing(null)} /></li>
        ) : (
          <li key={d.id} className="p-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <a className="font-semibold text-blue-700 hover:underline" href={`https://${d.domain}`} target="_blank" rel="noreferrer">{d.domain}</a>
                <div className="text-slate-600">
                  {[d.registrar && `registrar ${d.registrar}`, d.dns_host && `DNS bij ${d.dns_host}`].filter(Boolean).join(' · ') || 'Geen registrar ingevuld'}
                </div>
              </div>
              <div className="flex gap-2">
                {d.ssl_check && (
                  <button type="button" disabled={checking === d.id} onClick={() => check(d)} className="border rounded-md px-2.5 py-1 disabled:opacity-50 cursor-pointer">
                    {checking === d.id ? 'Controleren...' : 'SSL nu controleren'}
                  </button>
                )}
                <button type="button" onClick={() => setEditing(d.id)} className="border rounded-md px-2.5 py-1 cursor-pointer">Bewerken</button>
                <button
                  type="button"
                  onClick={() => window.confirm(`Domein ${d.domain} verwijderen?`) && act(() => send(`/api/domains/${d.id}`, 'DELETE'), `Domein ${d.domain} verwijderd.`)}
                  className="text-red-700 rounded-md px-2.5 py-1 hover:bg-red-50 cursor-pointer"
                >Verwijderen</button>
              </div>
            </div>
            <div className="mt-2 grid sm:grid-cols-2 gap-2">
              <div className="rounded bg-slate-50 p-2">
                <div className="text-xs text-slate-500">Domeinregistratie</div>
                {d.expires_on ? <>verloopt op {dmy(d.expires_on)} <Badge date={d.expires_on} /></> : <span className="text-slate-500">geen datum</span>}
              </div>
              <div className="rounded bg-slate-50 p-2">
                <div className="text-xs text-slate-500">SSL-certificaat</div>
                {!d.ssl_check ? <span className="text-slate-500">niet gecontroleerd</span> : (
                  <>
                    {sslDate(d) ? <>geldig tot {dmy(sslDate(d))}{d.ssl_issuer ? ` (${d.ssl_issuer})` : ''} <Badge date={sslDate(d)} /></> : null}
                    {d.ssl_error && <div className="text-red-700 font-semibold">{d.ssl_error}</div>}
                    {!d.ssl_checked_at && <span className="text-slate-500">nog niet gecontroleerd</span>}
                    {d.ssl_checked_at && <div className="text-xs text-slate-500">gecontroleerd {formatDate(d.ssl_checked_at)}</div>}
                  </>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
