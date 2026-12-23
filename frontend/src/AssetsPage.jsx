import { useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { ASSET_TYPES, ASSET_STATUSES, warrantyBadge, warrantyDays, assetLabel } from './assets.js'
import { formatDate } from './format.js'
import { CLOSED_STATUSES } from './sla.js'
import TypeIcon from './TypeIcon.jsx'

const EMPTY = {
  type: 'Laptop', brand_model: '', serial_number: '', asset_tag: '', client_id: '', contact_id: '',
  location: '', purchase_date: '', warranty_until: '', status: 'In gebruik', notes: ''
}

function AssetForm({ initial, clients, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState({ ...EMPTY, ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ''])) })
  const set = key => e => setForm({ ...form, [key]: e.target.value, ...(key === 'client_id' ? { contact_id: '' } : {}) })
  const contacts = clients.find(c => String(c.id) === String(form.client_id))?.contacts || []
  const input = 'w-full border rounded-md px-2.5 py-1.5 mt-1'

  return (
    <form className="grid sm:grid-cols-2 gap-3" onSubmit={e => {
      e.preventDefault()
      onSubmit({
        ...form,
        client_id: form.client_id ? Number(form.client_id) : null,
        contact_id: form.contact_id ? Number(form.contact_id) : null,
        purchase_date: form.purchase_date || null,
        warranty_until: form.warranty_until || null
      })
    }}>
      <label className="block"><span className="text-sm font-semibold">Type</span>
        <select className={input} value={form.type} onChange={set('type')}>{ASSET_TYPES.map(t => <option key={t}>{t}</option>)}</select>
      </label>
      <label className="block"><span className="text-sm font-semibold">Merk / model *</span>
        <input className={input} required maxLength={120} value={form.brand_model} onChange={set('brand_model')} />
      </label>
      <label className="block"><span className="text-sm font-semibold">Klant</span>
        <select className={input} value={form.client_id} onChange={set('client_id')}>
          <option value="">Geen (eigen voorraad)</option>
          {clients.filter(c => c.active || String(c.id) === String(form.client_id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="block"><span className="text-sm font-semibold">Gebruiker</span>
        <select className={input} value={form.contact_id} onChange={set('contact_id')} disabled={!form.client_id}>
          <option value="">Geen</option>
          {contacts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="block"><span className="text-sm font-semibold">Serienummer</span>
        <input className={input} maxLength={80} value={form.serial_number} onChange={set('serial_number')} />
      </label>
      <label className="block"><span className="text-sm font-semibold">Assetnummer</span>
        <input className={input} maxLength={40} value={form.asset_tag} onChange={set('asset_tag')} />
      </label>
      <label className="block"><span className="text-sm font-semibold">Locatie</span>
        <input className={input} maxLength={120} value={form.location} onChange={set('location')} />
      </label>
      <label className="block"><span className="text-sm font-semibold">Status</span>
        <select className={input} value={form.status} onChange={set('status')}>{ASSET_STATUSES.map(s => <option key={s}>{s}</option>)}</select>
      </label>
      <label className="block"><span className="text-sm font-semibold">Aanschafdatum</span>
        <input type="date" className={input} value={form.purchase_date} onChange={set('purchase_date')} />
      </label>
      <label className="block"><span className="text-sm font-semibold">Garantie tot</span>
        <input type="date" className={input} value={form.warranty_until} onChange={set('warranty_until')} />
      </label>
      <label className="block sm:col-span-2"><span className="text-sm font-semibold">Notities</span>
        <textarea className={input} rows={2} maxLength={2000} value={form.notes} onChange={set('notes')} />
      </label>
      <div className="sm:col-span-2 flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-bold cursor-pointer">{submitLabel}</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

export default function AssetsPage({ assets, clients, onReload, onOpenTicket, initialClient = '' }) {
  const [search, setSearch] = useState('')
  const [clientFilter, setClientFilter] = useState(initialClient)
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('actief')
  const [warrantyOnly, setWarrantyOnly] = useState(false)
  const [mode, setMode] = useState(null) // null | 'new' | {edit: id} | {view: id}
  const [detail, setDetail] = useState(null)
  const [message, setMessage] = useState(null)

  useEffect(() => { setClientFilter(initialClient) }, [initialClient])

  const clientName = id => clients.find(c => c.id === id)?.name || null
  const contactName = (cid, id) => clients.find(c => c.id === cid)?.contacts.find(x => x.id === id)?.name || null

  const term = search.trim().toLowerCase()
  const visible = assets.filter(a =>
    (!clientFilter || String(a.client_id ?? '__geen__') === clientFilter) &&
    (!typeFilter || a.type === typeFilter) &&
    (statusFilter === 'alle' || (statusFilter === 'actief' ? a.status !== 'Afgeschreven' : a.status === statusFilter)) &&
    (!warrantyOnly || (warrantyDays(a) !== null && warrantyDays(a) <= 60 && a.status !== 'Afgeschreven')) &&
    (!term || `${a.brand_model} ${a.serial_number || ''} ${a.asset_tag || ''} ${clientName(a.client_id) || ''} ${a.location || ''}`.toLowerCase().includes(term)))

  const expiring = assets.filter(a => a.status !== 'Afgeschreven' && warrantyDays(a) !== null && warrantyDays(a) >= 0 && warrantyDays(a) <= 60).length

  async function request(url, method, body, success) {
    setMessage(null)
    const response = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!response.ok) {
      setMessage({ kind: 'error', text: await readError(response, 'Opslaan mislukt.') })
      return null
    }
    setMessage({ kind: 'ok', text: success })
    await onReload()
    return response.json().catch(() => ({}))
  }

  async function openDetail(id) {
    setMode({ view: id })
    const response = await apiFetch(`/api/assets/${id}`)
    setDetail(response.ok ? await response.json() : null)
  }

  const viewing = mode?.view ? assets.find(a => a.id === mode.view) : null
  const editing = mode?.edit ? assets.find(a => a.id === mode.edit) : null

  return (
    <div className="space-y-6">
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'}
          className={`p-3 rounded text-sm ${message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>{message.text}</p>
      )}

      {(mode === 'new' || editing) && (
        <section className="bg-white rounded-xl shadow p-4">
          <h3 className="text-base font-semibold mb-4">{editing ? `${assetLabel(editing)} bewerken` : 'Nieuw apparaat'}</h3>
          <AssetForm
            key={editing?.id || 'new'}
            initial={editing || (clientFilter && clientFilter !== '__geen__' ? { client_id: clientFilter } : {})}
            clients={clients}
            submitLabel={editing ? 'Opslaan' : 'Apparaat toevoegen'}
            onCancel={() => setMode(null)}
            onSubmit={async form => {
              const ok = editing
                ? await request(`/api/assets/${editing.id}`, 'PATCH', form, 'Apparaat bijgewerkt.')
                : await request('/api/assets', 'POST', form, `${form.brand_model} toegevoegd.`)
              if (ok) setMode(null)
            }}
          />
        </section>
      )}

      {viewing && (
        <section className="bg-white rounded-xl shadow p-4">
          <div className="flex flex-wrap justify-between gap-3 mb-3">
            <h3 className="text-base font-semibold"><TypeIcon type={viewing.type} size={17} /> {assetLabel(viewing)}</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode({ edit: viewing.id })} className="border rounded-md px-2.5 py-1 text-sm cursor-pointer">Bewerken</button>
              <button type="button" onClick={() => setMode(null)} className="border rounded-md px-2.5 py-1 text-sm cursor-pointer">Sluiten</button>
            </div>
          </div>
          <dl className="grid sm:grid-cols-3 gap-3 text-sm mb-4">
            <div><dt className="text-slate-500">Klant</dt><dd className="font-semibold">{clientName(viewing.client_id) || 'Eigen voorraad'}</dd></div>
            <div><dt className="text-slate-500">Gebruiker</dt><dd className="font-semibold">{contactName(viewing.client_id, viewing.contact_id) || '–'}</dd></div>
            <div><dt className="text-slate-500">Status</dt><dd className="font-semibold">{viewing.status}</dd></div>
            <div><dt className="text-slate-500">Serienummer</dt><dd className="font-semibold">{viewing.serial_number || '–'}</dd></div>
            <div><dt className="text-slate-500">Locatie</dt><dd className="font-semibold">{viewing.location || '–'}</dd></div>
            <div><dt className="text-slate-500">Aanschaf / garantie</dt><dd className="font-semibold">{viewing.purchase_date || '–'} / {viewing.warranty_until || '–'}</dd></div>
            {viewing.notes && <div className="sm:col-span-3"><dt className="text-slate-500">Notities</dt><dd className="whitespace-pre-wrap">{viewing.notes}</dd></div>}
          </dl>
          <h4 className="font-semibold mb-2">Tickethistorie ({detail?.tickets?.length ?? '…'})</h4>
          {detail?.tickets?.length ? (
            <ul className="divide-y border rounded-lg text-sm">
              {detail.tickets.map(t => (
                <li key={t.id}>
                  <button type="button" onClick={() => onOpenTicket(t.id)} className="w-full text-left p-2 hover:bg-slate-50 flex justify-between gap-3 cursor-pointer">
                    <span><span className="text-slate-500">#{t.id}</span> {t.title} <span className="text-xs text-slate-500">· {formatDate(t.created_at)}</span></span>
                    <span className={`text-xs rounded-full px-2 py-0.5 h-fit ${CLOSED_STATUSES.includes(t.status) ? 'bg-slate-100' : 'bg-blue-100 text-blue-800'}`}>{t.status}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-500">Nog niet gekoppeld aan tickets.</p>}
        </section>
      )}

      <section className="bg-white rounded-xl shadow p-4">
        <div className="flex flex-wrap items-end gap-3 mb-4">
          <input className="border rounded-md px-2.5 py-1.5 flex-1 min-w-48" placeholder="Zoek op model, serie-/assetnummer, klant of locatie..."
            aria-label="Zoek apparaten" value={search} onChange={e => setSearch(e.target.value)} />
          <select className="border rounded-md px-2.5 py-1.5" aria-label="Klant (inventaris)" value={clientFilter} onChange={e => setClientFilter(e.target.value)}>
            <option value="">Alle klanten</option>
            <option value="__geen__">Eigen voorraad</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="border rounded-md px-2.5 py-1.5" aria-label="Type" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            <option value="">Alle types</option>{ASSET_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
          <select className="border rounded-md px-2.5 py-1.5" aria-label="Status (inventaris)" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="actief">Niet afgeschreven</option><option value="alle">Alle statussen</option>
            {ASSET_STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={warrantyOnly} onChange={e => setWarrantyOnly(e.target.checked)} />
            Garantie (bijna) verlopen
            {expiring > 0 && <span className="text-xs font-bold rounded-full bg-amber-200 text-amber-900 px-2">{expiring}</span>}
          </label>
          <button type="button" onClick={() => setMode('new')} className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-bold cursor-pointer">Nieuw apparaat</button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b">
                <th className="py-2 pr-3 font-medium">Apparaat</th>
                <th className="py-2 pr-3 font-medium">Klant / gebruiker</th>
                <th className="py-2 pr-3 font-medium">Serienummer</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium">Garantie</th>
                <th className="py-2 font-medium text-right">Tickets</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(a => {
                const badge = warrantyBadge(a)
                return (
                  <tr key={a.id} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="py-2 pr-3">
                      <button type="button" onClick={() => openDetail(a.id)} className="text-left font-semibold text-blue-700 hover:underline cursor-pointer">
                        <TypeIcon type={a.type} /> {assetLabel(a)}
                      </button>
                    </td>
                    <td className="py-2 pr-3">{clientName(a.client_id) || 'Eigen voorraad'}
                      {a.contact_id && <span className="block text-xs text-slate-500">{contactName(a.client_id, a.contact_id)}</span>}</td>
                    <td className="py-2 pr-3">{a.serial_number || '–'}</td>
                    <td className="py-2 pr-3">{a.status}</td>
                    <td className="py-2 pr-3">{a.warranty_until || '–'}
                      {badge && <span className={`block w-fit text-xs rounded-full px-2 mt-0.5 ${badge.tone}`}>{badge.text}</span>}</td>
                    <td className="py-2 text-right tabular-nums">{a.ticket_count}</td>
                  </tr>
                )
              })}
              {!visible.length && <tr><td colSpan={6} className="py-3 text-slate-500">Geen apparaten gevonden.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
