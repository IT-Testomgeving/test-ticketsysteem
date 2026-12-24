import { useEffect, useMemo, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'
import { CLOSED_STATUSES } from './sla.js'
import ContractsSection from './ContractsSection.jsx'
import BundlesSection, { BalanceBadge } from './BundlesSection.jsx'
import MonthReportButton from './MonthReportButton.jsx'
import { LicensesSection, DomainsSection } from './ExpirySections.jsx'
import { activeContract } from './contracts.js'
import { ClientDocsSection } from './ClientDocs.jsx'
import { HealthBadge, HealthPanel } from './ClientHealth.jsx'

const EMPTY_CLIENT = { name: '', client_number: '', email: '', phone: '', address: '', notes: '' }
const EMPTY_CONTACT = { name: '', role: '', email: '', phone: '' }

function Field({ label, children, wide }) {
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </label>
  )
}

const input = 'w-full border rounded-md px-2.5 py-1.5 mt-1'

function ClientForm({ initial, onSubmit, submitLabel, onCancel }) {
  const [form, setForm] = useState({ ...EMPTY_CLIENT, ...initial })
  const set = key => e => setForm({ ...form, [key]: e.target.value })

  return (
    <form
      onSubmit={e => { e.preventDefault(); onSubmit(form) }}
      className="grid sm:grid-cols-2 gap-3"
    >
      <Field label="Naam *"><input className={input} required maxLength={120} value={form.name} onChange={set('name')} /></Field>
      <Field label="Klantnummer"><input className={input} maxLength={30} value={form.client_number || ''} onChange={set('client_number')} /></Field>
      <Field label="E-mail"><input type="email" className={input} maxLength={254} value={form.email || ''} onChange={set('email')} /></Field>
      <Field label="Telefoon"><input className={input} maxLength={40} value={form.phone || ''} onChange={set('phone')} /></Field>
      <Field label="Adres" wide><input className={input} maxLength={300} value={form.address || ''} onChange={set('address')} /></Field>
      <Field label="Notities" wide>
        <textarea className={input} rows={3} maxLength={5000} value={form.notes || ''} onChange={set('notes')} />
      </Field>
      <div className="sm:col-span-2 flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-bold cursor-pointer">{submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>}
      </div>
    </form>
  )
}

function ContactRow({ contact, onSave, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(contact)
  const set = key => e => setForm({ ...form, [key]: e.target.value })

  if (editing) {
    return (
      <li className="p-3">
        <form
          onSubmit={async e => { e.preventDefault(); if (await onSave(contact, form)) setEditing(false) }}
          className="grid sm:grid-cols-2 gap-2"
        >
          <input className="border rounded-md px-2.5 py-1.5" aria-label="Naam contactpersoon" required maxLength={120} value={form.name} onChange={set('name')} />
          <input className="border rounded-md px-2.5 py-1.5" aria-label="Functie" placeholder="Functie" maxLength={80} value={form.role || ''} onChange={set('role')} />
          <input className="border rounded-md px-2.5 py-1.5" aria-label="E-mail contactpersoon" type="email" placeholder="E-mail" maxLength={254} value={form.email || ''} onChange={set('email')} />
          <input className="border rounded-md px-2.5 py-1.5" aria-label="Telefoon contactpersoon" placeholder="Telefoon" maxLength={40} value={form.phone || ''} onChange={set('phone')} />
          <div className="sm:col-span-2 flex gap-2">
            <button className="bg-blue-600 text-white rounded-md px-2.5 py-1 font-semibold cursor-pointer">Opslaan</button>
            <button type="button" onClick={() => setEditing(false)} className="border rounded-md px-2.5 py-1 cursor-pointer">Annuleren</button>
          </div>
        </form>
      </li>
    )
  }

  return (
    <li className="p-3 flex flex-wrap items-start justify-between gap-3">
      <div className="text-sm">
        <div className="font-semibold">{contact.name}{contact.role && <span className="font-normal text-slate-500"> · {contact.role}</span>}</div>
        <div className="text-slate-600 space-x-3">
          {contact.phone && <a className="text-blue-700 hover:underline" href={`tel:${contact.phone.replace(/\s/g, '')}`}>{contact.phone}</a>}
          {contact.email && <a className="text-blue-700 hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a>}
        </div>
      </div>
      <div className="flex gap-2 text-sm">
        <button type="button" onClick={() => setEditing(true)} className="border rounded-md px-2.5 py-1 cursor-pointer">Bewerken</button>
        <button type="button" onClick={() => onDelete(contact)} className="text-red-700 rounded-md px-2.5 py-1 hover:bg-red-50 cursor-pointer">Verwijderen</button>
      </div>
    </li>
  )
}

export default function ClientsPage({ clients, health = [], tickets, assets = [], onOpenAssets, onReload, onOpenTicket, onNewTicket, nameOf, isAdmin = false, initialSelected = null, onViewClient }) {
  const [search, setSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [selectedId, setSelectedId] = useState(initialSelected)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (selectedId) onViewClient?.(selectedId) }, [selectedId])
  const [mode, setMode] = useState('view') // view | edit | new
  const [contact, setContact] = useState(EMPTY_CONTACT)
  const [message, setMessage] = useState(null)

  const openCount = useMemo(() => {
    const counts = new Map()
    for (const t of tickets) {
      if (t.client_id && !CLOSED_STATUSES.includes(t.status)) counts.set(t.client_id, (counts.get(t.client_id) || 0) + 1)
    }
    return counts
  }, [tickets])

  const term = search.trim().toLowerCase()
  const visible = clients.filter(c =>
    (showArchived || c.active) &&
    (!term || `${c.name} ${c.client_number || ''} ${c.contacts.map(x => x.name).join(' ')}`.toLowerCase().includes(term)))

  const selected = clients.find(c => c.id === selectedId) || null
  const clientTickets = selected
    ? tickets.filter(t => t.client_id === selected.id)
        .sort((a, b) => Number(CLOSED_STATUSES.includes(a.status)) - Number(CLOSED_STATUSES.includes(b.status)) || b.id - a.id)
    : []

  async function request(url, method, body, success) {
    setMessage(null)
    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      })
      if (!response.ok) {
        setMessage({ kind: 'error', text: await readError(response, 'Opslaan mislukt.') })
        return null
      }
      if (success) setMessage({ kind: 'ok', text: success })
      await onReload()
      return await response.json().catch(() => ({}))
    } catch {
      setMessage({ kind: 'error', text: 'Opslaan mislukt.' })
      return null
    }
  }

  async function createClient(form) {
    const created = await request('/api/clients', 'POST', form, `Klant "${form.name.trim()}" toegevoegd.`)
    if (created?.id) { setSelectedId(created.id); setMode('view') }
  }

  async function saveClient(form) {
    const { name, client_number, email, phone, address, notes } = form
    if (await request(`/api/clients/${selected.id}`, 'PATCH', { name, client_number, email, phone, address, notes }, 'Klant bijgewerkt.')) {
      setMode('view')
    }
  }

  async function addContact(e) {
    e.preventDefault()
    if (await request(`/api/clients/${selected.id}/contacts`, 'POST', contact, `Contactpersoon ${contact.name.trim()} toegevoegd.`)) {
      setContact(EMPTY_CONTACT)
    }
  }

  return (
    <div className="grid lg:grid-cols-5 gap-6">
      <section className="lg:col-span-2 bg-white rounded-xl shadow p-4 h-fit">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-semibold">Klanten ({visible.length})</h3>
          <button
            type="button"
            onClick={() => { setMode('new'); setSelectedId(null); setMessage(null) }}
            className="bg-blue-600 text-white rounded-md px-3 py-1.5 text-sm font-bold cursor-pointer"
          >
            Nieuwe klant
          </button>
        </div>
        <input
          className="w-full border rounded-md px-2.5 py-1.5 mb-3"
          placeholder="Zoek op naam, klantnummer of contactpersoon..."
          aria-label="Zoek klanten"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm text-slate-600 mb-3 cursor-pointer">
          <input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} />
          Gearchiveerde klanten tonen
        </label>

        <ul className="divide-y border rounded-lg max-h-[60vh] overflow-y-auto">
          {visible.map(c => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => { setSelectedId(c.id); setMode('view'); setMessage(null) }}
                className={`w-full text-left p-3 flex items-center justify-between gap-3 cursor-pointer ${
                  c.id === selectedId ? 'bg-blue-50' : 'hover:bg-slate-50'
                }`}
              >
                <span className="min-w-0">
                  <span className={`block font-semibold truncate ${c.active ? '' : 'text-slate-400 line-through'}`}>{c.name}</span>
                  <span className="block text-xs text-slate-500">
                    {c.client_number ? `#${c.client_number} · ` : ''}{c.contacts.length} contactpersonen
                    {activeContract(c) ? ` · ${activeContract(c).type}` : ''}
                  </span>
                  {c.bundle && <BalanceBadge bundle={c.bundle} className="mt-1 inline-block" />}
                  <span className="block"><HealthBadge health={health.find(h => h.client_id === c.id)} /></span>
                </span>
                {openCount.get(c.id) > 0 && (
                  <span className="text-xs font-bold rounded-full bg-blue-600 text-white px-2 py-0.5 shrink-0" title="Openstaande tickets">
                    {openCount.get(c.id)}
                  </span>
                )}
              </button>
            </li>
          ))}
          {visible.length === 0 && <li className="p-3 text-sm text-slate-500">Geen klanten gevonden.</li>}
        </ul>
      </section>

      <div className="lg:col-span-3 space-y-6">
        {message && (
          <p
            role={message.kind === 'error' ? 'alert' : 'status'}
            className={`p-3 rounded text-sm ${message.kind === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}
          >
            {message.text}
          </p>
        )}

        {mode === 'new' && (
          <section className="bg-white rounded-xl shadow p-4">
            <h3 className="text-base font-semibold mb-4">Nieuwe klant</h3>
            <ClientForm initial={EMPTY_CLIENT} onSubmit={createClient} submitLabel="Klant toevoegen" onCancel={() => setMode('view')} />
          </section>
        )}

        {mode !== 'new' && !selected && (
          <p className="bg-white rounded-xl shadow p-4 text-slate-500">Kies een klant of voeg een nieuwe klant toe.</p>
        )}

        {mode !== 'new' && selected && (
          <>
            <section className="bg-white rounded-xl shadow p-4">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-xl font-semibold">{selected.name}</h3>
                  {!selected.active && <span className="text-xs font-bold rounded bg-slate-200 px-2 py-0.5">Gearchiveerd</span>}
                </div>
                <div className="flex flex-wrap gap-2 text-sm">
                  <button type="button" onClick={() => onNewTicket(selected.id)} className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">
                    Nieuw ticket voor deze klant
                  </button>
                  {mode === 'view' && (
                    <button type="button" onClick={() => setMode('edit')} className="border rounded-md px-3 py-1.5 cursor-pointer">Bewerken</button>
                  )}
                  <button
                    type="button"
                    onClick={() => request(`/api/clients/${selected.id}`, 'PATCH', { active: !selected.active },
                      selected.active ? `${selected.name} is gearchiveerd.` : `${selected.name} is weer actief.`)}
                    className="border rounded-md px-3 py-1.5 cursor-pointer"
                  >
                    {selected.active ? 'Archiveren' : 'Terugzetten'}
                  </button>
                </div>
              </div>

              {mode === 'edit' ? (
                <ClientForm key={selected.id} initial={selected} onSubmit={saveClient} submitLabel="Opslaan" onCancel={() => setMode('view')} />
              ) : (
                <dl className="grid sm:grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-slate-500">Klantnummer</dt><dd className="font-semibold">{selected.client_number || '–'}</dd></div>
                  <div><dt className="text-slate-500">Telefoon</dt><dd className="font-semibold">{selected.phone ? <a className="text-blue-700 hover:underline" href={`tel:${selected.phone.replace(/\s/g, '')}`}>{selected.phone}</a> : '–'}</dd></div>
                  <div><dt className="text-slate-500">E-mail</dt><dd className="font-semibold">{selected.email ? <a className="text-blue-700 hover:underline" href={`mailto:${selected.email}`}>{selected.email}</a> : '–'}</dd></div>
                  <div><dt className="text-slate-500">Adres</dt><dd className="font-semibold">{selected.address || '–'}</dd></div>
                  {selected.notes && <div className="sm:col-span-2"><dt className="text-slate-500">Notities</dt><dd className="whitespace-pre-wrap">{selected.notes}</dd></div>}
                </dl>
              )}
              {selected.active && health.length > 0 && <div className="mt-4"><HealthPanel health={health.find(h => h.client_id === selected.id)} /></div>}
            </section>

            <section className="bg-white rounded-xl shadow p-4" aria-label="Maandoverzicht">
              <h3 className="text-[15px] font-semibold mb-1">Maandoverzicht</h3>
              <p className="text-sm text-slate-500 mb-3">Alle urenregels van een maand met bedragen en strippenkaart, als PDF met logo.</p>
              <MonthReportButton key={`report-${selected.id}`} clientId={selected.id} />
            </section>

            <ContractsSection key={`contracts-${selected.id}`} client={selected} isAdmin={isAdmin} request={request} />
            {(selected.bundle || isAdmin || activeContract(selected)?.type === 'Strippenkaart') && (
              <BundlesSection key={`bundles-${selected.id}`} client={selected} isAdmin={isAdmin} request={request} />
            )}

            <section className="bg-white rounded-xl shadow p-4">
              <h3 className="text-[15px] font-semibold mb-3">Contactpersonen ({selected.contacts.length})</h3>
              {selected.contacts.length > 0 && (
                <ul className="divide-y border rounded-lg mb-4">
                  {selected.contacts.map(c => (
                    <ContactRow
                      key={c.id}
                      contact={c}
                      onSave={(old, form) => request(`/api/contacts/${old.id}`, 'PATCH',
                        { name: form.name, role: form.role, email: form.email, phone: form.phone }, 'Contactpersoon bijgewerkt.')}
                      onDelete={c2 => window.confirm(`${c2.name} verwijderen?`) &&
                        request(`/api/contacts/${c2.id}`, 'DELETE', null, `${c2.name} verwijderd.`)}
                    />
                  ))}
                </ul>
              )}
              <form onSubmit={addContact} className="grid sm:grid-cols-4 gap-2">
                <input className="border rounded-md px-2.5 py-1.5" aria-label="Naam nieuwe contactpersoon" placeholder="Naam *" required maxLength={120}
                  value={contact.name} onChange={e => setContact({ ...contact, name: e.target.value })} />
                <input className="border rounded-md px-2.5 py-1.5" aria-label="Functie nieuwe contactpersoon" placeholder="Functie" maxLength={80}
                  value={contact.role} onChange={e => setContact({ ...contact, role: e.target.value })} />
                <input className="border rounded-md px-2.5 py-1.5" aria-label="E-mail nieuwe contactpersoon" type="email" placeholder="E-mail" maxLength={254}
                  value={contact.email} onChange={e => setContact({ ...contact, email: e.target.value })} />
                <input className="border rounded-md px-2.5 py-1.5" aria-label="Telefoon nieuwe contactpersoon" placeholder="Telefoon" maxLength={40}
                  value={contact.phone} onChange={e => setContact({ ...contact, phone: e.target.value })} />
                <button className="sm:col-span-4 bg-blue-600 text-white rounded-lg p-2 font-semibold cursor-pointer">Contactpersoon toevoegen</button>
              </form>
            </section>

            <ClientDocsSection key={`docs-${selected.id}`} clientId={selected.id} />

            <LicensesSection key={`lic-${selected.id}`} clientId={selected.id} />
            <DomainsSection key={`dom-${selected.id}`} clientId={selected.id} />

            <section className="bg-white rounded-xl shadow p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[15px] font-semibold">
                  Apparaten ({assets.filter(a => a.client_id === selected.id && a.status !== 'Afgeschreven').length})
                </h3>
                <button type="button" onClick={() => onOpenAssets?.(selected.id)} className="text-sm text-blue-700 underline cursor-pointer">
                  Inventaris van deze klant
                </button>
              </div>
            </section>

            <section className="bg-white rounded-xl shadow p-4">
              <h3 className="text-[15px] font-semibold mb-3">
                Tickets ({clientTickets.length}, waarvan {clientTickets.filter(t => !CLOSED_STATUSES.includes(t.status)).length} open)
              </h3>
              {clientTickets.length ? (
                <ul className="divide-y border rounded-lg">
                  {clientTickets.map(t => (
                    <li key={t.id}>
                      <button type="button" onClick={() => onOpenTicket(t.id)} className="w-full text-left p-3 hover:bg-slate-50 flex justify-between gap-3 cursor-pointer">
                        <span className="min-w-0">
                          <span className="text-slate-500 text-sm">#{t.id} </span>
                          <span className="font-semibold">{t.title}</span>
                          <span className="block text-xs text-slate-500">
                            {formatDate(t.created_at)}{t.assigned_to ? ` · ${nameOf(t.assigned_to)}` : ''}
                          </span>
                        </span>
                        <span className={`text-xs font-semibold rounded-full px-2 py-1 h-fit shrink-0 ${
                          CLOSED_STATUSES.includes(t.status) ? 'bg-slate-100 text-slate-600' : 'bg-blue-100 text-blue-800'
                        }`}>{t.status}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">Nog geen tickets voor deze klant.</p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
