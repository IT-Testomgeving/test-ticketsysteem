import { useCallback, useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'
import { KeyRound, ExternalLink, FileText, Truck, Network, Pencil, Trash2, Plus } from './icons.js'

// Vaste velden, in dezelfde volgorde als api/_lib/docs.js
const DOC_FIELDS = [
  ['isp', 'Internetprovider', 'bijv. KPN Zakelijk'],
  ['connection', 'Verbinding', 'bijv. glasvezel 500/500'],
  ['ip_range', 'IP-reeks', 'bijv. 192.168.10.0/24'],
  ['gateway', 'Gateway', 'bijv. 192.168.10.1'],
  ['router', 'Router/firewall', 'merk, type en locatie'],
  ['wifi_name', 'Wifi-netwerk', 'netwerknaam (geen sleutel)'],
  ['domain', 'Domein', 'bijv. dekorrel.nl'],
  ['dns_host', 'DNS beheerd bij', 'bijv. TransIP'],
  ['mail_env', 'Mailomgeving', 'bijv. Microsoft 365'],
  ['backup', 'Back-up', 'wat, waarheen, hoe vaak'],
  ['remote_access', 'Beheer op afstand', 'bijv. RMM-agent op alle pc\'s']
]

const SUPPLIER_FIELDS = [
  ['name', 'Naam', true, 'bijv. KPN'],
  ['supplies', 'Levert', false, 'bijv. internet en telefonie'],
  ['contact_name', 'Contactpersoon', false, ''],
  ['phone', 'Telefoon', false, ''],
  ['email', 'E-mail', false, ''],
  ['customer_number', 'Klantnummer', false, ''],
  ['portal_url', 'Portaal', false, 'https://...'],
  ['notes', 'Notities', false, '']
]

const REF_FIELDS = [
  ['name', 'Naam', true, 'bijv. Router admin'],
  ['vault', 'Kluis', true, 'bijv. Bitwarden'],
  ['location', 'Map of item in de kluis', false, 'bijv. Klanten › De Korrel › Router'],
  ['url', 'Link', false, 'https://... (naar het item in de kluis)'],
  ['notes', 'Notities', false, '']
]

const NO_SECRETS = 'Zet hier nooit een wachtwoord of sleutel. Leg alleen vast waar het in de kluis staat.'

async function send(url, method, body) {
  const response = await apiFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  if (!response.ok) throw new Error(await readError(response, 'Opslaan mislukt.'))
  return response.json().catch(() => ({}))
}

function useDocs(clientId) {
  const [docs, setDocs] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      const response = await apiFetch(`/api/clients/${clientId}/docs`)
      if (!response.ok) throw new Error(await readError(response, 'Documentatie ophalen mislukt.'))
      setDocs(await response.json())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [clientId])
  useEffect(() => { load() }, [load])
  return { docs, setDocs, error, load }
}

const input = 'w-full border rounded-md px-2.5 py-1.5'

function FieldsTab({ clientId, docs, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(docs.fields)
  const [message, setMessage] = useState(null)
  const filled = DOC_FIELDS.filter(([key]) => docs.fields[key])

  async function save(e) {
    e.preventDefault()
    try {
      const body = Object.fromEntries([...DOC_FIELDS.map(([k]) => k), 'notes'].map(k => [k, form[k] || null]))
      onSaved(await send(`/api/clients/${clientId}/docs`, 'PUT', body))
      setEditing(false)
      setMessage({ ok: true, text: 'Documentatie opgeslagen.' })
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  if (editing) {
    return (
      <form onSubmit={save} aria-label="Netwerk en omgeving bewerken" className="space-y-3">
        <p className="text-xs text-slate-500">{NO_SECRETS}</p>
        {message && !message.ok && <p role="alert" className="text-sm text-red-700">{message.text}</p>}
        <div className="grid sm:grid-cols-2 gap-x-4 gap-y-2">
          {DOC_FIELDS.map(([key, label, placeholder]) => (
            <label key={key} className="text-sm">
              <span className="text-slate-600">{label}</span>
              <input className={input} placeholder={placeholder} value={form[key] || ''} onChange={e => setForm({ ...form, [key]: e.target.value })} />
            </label>
          ))}
          <label className="text-sm sm:col-span-2">
            <span className="text-slate-600">Notities</span>
            <textarea className={input} rows={3} value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} />
          </label>
        </div>
        <div className="flex gap-2">
          <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">Opslaan</button>
          <button type="button" onClick={() => { setForm(docs.fields); setEditing(false); setMessage(null) }} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
        </div>
      </form>
    )
  }

  return (
    <div>
      {message?.ok && <p role="status" className="text-sm text-green-700 mb-2">{message.text}</p>}
      {filled.length || docs.fields.notes ? (
        <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm mb-3">
          {filled.map(([key, label]) => (
            <div key={key} className="flex gap-3 border-b border-slate-100 pb-1.5">
              <dt className="text-slate-500 w-36 shrink-0">{label}</dt>
              <dd className="font-medium break-words min-w-0">{docs.fields[key]}</dd>
            </div>
          ))}
          {docs.fields.notes && (
            <div className="sm:col-span-2"><dt className="text-slate-500">Notities</dt><dd className="whitespace-pre-wrap">{docs.fields.notes}</dd></div>
          )}
        </dl>
      ) : (
        <p className="text-sm text-slate-500 mb-3">Nog niets vastgelegd over het netwerk en de omgeving van deze klant.</p>
      )}
      <button type="button" onClick={() => { setForm(docs.fields); setEditing(true); setMessage(null) }} className="inline-flex items-center gap-1.5 border rounded-md px-2.5 py-1 text-sm cursor-pointer">
        <Pencil size={13} aria-hidden="true" /> Gegevens bewerken
      </button>
    </div>
  )
}

function PagesTab({ clientId, docs, onChanged }) {
  const [openId, setOpenId] = useState(null)
  const [page, setPage] = useState(null)
  const [form, setForm] = useState(null)
  const [message, setMessage] = useState(null)

  async function open(id) {
    setMessage(null)
    setForm(null)
    try {
      const response = await apiFetch(`/api/doc-pages/${id}`)
      if (!response.ok) throw new Error(await readError(response, 'Pagina ophalen mislukt.'))
      setPage(await response.json())
      setOpenId(id)
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  async function save(e) {
    e.preventDefault()
    try {
      const saved = form.id
        ? await send(`/api/doc-pages/${form.id}`, 'PATCH', { title: form.title, body: form.body })
        : await send(`/api/clients/${clientId}/doc-pages`, 'POST', { title: form.title, body: form.body })
      setForm(null)
      setPage(saved)
      setOpenId(saved.id)
      setMessage({ ok: true, text: `Pagina "${saved.title}" opgeslagen.` })
      onChanged()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  async function remove() {
    if (!window.confirm(`Pagina "${page.title}" verwijderen?`)) return
    try {
      await send(`/api/doc-pages/${page.id}`, 'DELETE')
      setMessage({ ok: true, text: `Pagina "${page.title}" verwijderd.` })
      setPage(null)
      setOpenId(null)
      onChanged()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  return (
    <div className="grid md:grid-cols-[14rem_1fr] gap-4">
      <div>
        <ul className="border rounded-md divide-y text-sm mb-2 empty:hidden">
          {docs.pages.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => open(p.id)} aria-current={openId === p.id ? 'true' : undefined}
                className={`w-full text-left px-3 py-2 flex items-center gap-2 cursor-pointer ${openId === p.id ? 'bg-blue-50 font-medium' : 'hover:bg-slate-50'}`}>
                <FileText size={14} className="text-slate-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{p.title}</span>
              </button>
            </li>
          ))}
        </ul>
        {!docs.pages.length && <p className="text-sm text-slate-500 mb-2">Nog geen pagina's.</p>}
        <button type="button" onClick={() => { setForm({ title: '', body: '' }); setMessage(null) }} className="inline-flex items-center gap-1.5 border rounded-md px-2.5 py-1 text-sm cursor-pointer">
          <Plus size={13} aria-hidden="true" /> Nieuwe pagina
        </button>
      </div>

      <div className="min-w-0">
        {message && <p role={message.ok ? 'status' : 'alert'} className={`text-sm mb-2 ${message.ok ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>}
        {form ? (
          <form onSubmit={save} aria-label="Pagina bewerken" className="space-y-2">
            <input className={input} aria-label="Titel pagina" placeholder="Titel, bijv. Netwerkschema" required maxLength={120}
              value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            <textarea className={`${input} font-mono text-[13px]`} aria-label="Inhoud pagina" rows={12} maxLength={20000}
              value={form.body || ''} onChange={e => setForm({ ...form, body: e.target.value })} />
            <p className="text-xs text-slate-500">{NO_SECRETS}</p>
            <div className="flex gap-2">
              <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">Pagina opslaan</button>
              <button type="button" onClick={() => setForm(null)} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
            </div>
          </form>
        ) : page ? (
          <article aria-label={page.title}>
            <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
              <div>
                <h4 className="font-semibold">{page.title}</h4>
                <p className="text-xs text-slate-500">Laatst bijgewerkt {formatDate(page.updated_at || page.created_at)}</p>
              </div>
              <div className="flex gap-1">
                <button type="button" onClick={() => setForm(page)} className="border rounded-md px-2.5 py-1 text-sm cursor-pointer">Bewerken</button>
                <button type="button" onClick={remove} aria-label={`Pagina ${page.title} verwijderen`} className="text-red-700 rounded-md px-2 py-1 hover:bg-red-50 cursor-pointer">
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="text-sm whitespace-pre-wrap border-t pt-3">{page.body || <span className="text-slate-500">Deze pagina is leeg.</span>}</div>
          </article>
        ) : (
          docs.pages.length > 0 && <p className="text-sm text-slate-500">Kies een pagina.</p>
        )}
      </div>
    </div>
  )
}

function ItemForm({ fields, initial, label, submitLabel, onSubmit, onCancel, hint }) {
  const [form, setForm] = useState(initial)
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(form) }} aria-label={label} className="grid sm:grid-cols-2 gap-2 border rounded-md p-3 bg-slate-50">
      {fields.map(([key, name, required, placeholder]) => (
        <label key={key} className={`text-sm ${key === 'notes' ? 'sm:col-span-2' : ''}`}>
          <span className="text-slate-600">{name}{required ? ' *' : ''}</span>
          <input className={`${input} bg-white`} required={required} placeholder={placeholder} value={form[key] || ''} onChange={e => setForm({ ...form, [key]: e.target.value })} />
        </label>
      ))}
      {hint && <p className="sm:col-span-2 text-xs text-slate-500">{hint}</p>}
      <div className="sm:col-span-2 flex gap-2">
        <button className="bg-blue-600 text-white rounded-md px-3 py-1.5 font-semibold cursor-pointer">{submitLabel}</button>
        <button type="button" onClick={onCancel} className="border rounded-md px-3 py-1.5 cursor-pointer">Annuleren</button>
      </div>
    </form>
  )
}

function ListTab({ items, fields, collectionUrl, itemUrl, noun, emptyText, hint, onChanged, renderItem }) {
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState(null)

  async function save(form) {
    const body = Object.fromEntries(fields.map(([k]) => [k, form[k] || null]))
    try {
      if (editing === 'new') await send(collectionUrl, 'POST', body)
      else await send(`${itemUrl}/${editing}`, 'PATCH', body)
      setMessage({ ok: true, text: editing === 'new' ? `${noun} "${form.name.trim()}" toegevoegd.` : `${noun} bijgewerkt.` })
      setEditing(null)
      onChanged()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  async function remove(item) {
    if (!window.confirm(`${noun} "${item.name}" verwijderen?`)) return
    try {
      await send(`${itemUrl}/${item.id}`, 'DELETE')
      setMessage({ ok: true, text: `${noun} "${item.name}" verwijderd.` })
      onChanged()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    }
  }

  const empty = Object.fromEntries(fields.map(([k]) => [k, '']))
  return (
    <div>
      {message && <p role={message.ok ? 'status' : 'alert'} className={`text-sm mb-2 ${message.ok ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>}
      {editing === 'new' && <div className="mb-3"><ItemForm fields={fields} initial={empty} label={`${noun} toevoegen`} submitLabel="Toevoegen" hint={hint} onSubmit={save} onCancel={() => setEditing(null)} /></div>}
      {!items.length && editing !== 'new' && <p className="text-sm text-slate-500 mb-3">{emptyText}</p>}
      <ul className="border rounded-md divide-y mb-3 empty:hidden">
        {items.map(item => editing === item.id ? (
          <li key={item.id} className="p-2"><ItemForm fields={fields} initial={item} label={`${noun} bewerken`} submitLabel="Opslaan" hint={hint} onSubmit={save} onCancel={() => setEditing(null)} /></li>
        ) : (
          <li key={item.id} className="px-3 py-2.5 flex items-start justify-between gap-3 text-sm">
            <div className="min-w-0">{renderItem(item)}</div>
            <div className="flex gap-1 shrink-0">
              <button type="button" onClick={() => setEditing(item.id)} aria-label={`${noun} ${item.name} bewerken`} className="rounded-md px-2 py-1 hover:bg-slate-100 cursor-pointer"><Pencil size={14} aria-hidden="true" /></button>
              <button type="button" onClick={() => remove(item)} aria-label={`${noun} ${item.name} verwijderen`} className="text-red-700 rounded-md px-2 py-1 hover:bg-red-50 cursor-pointer"><Trash2 size={14} aria-hidden="true" /></button>
            </div>
          </li>
        ))}
      </ul>
      {editing === null && (
        <button type="button" onClick={() => { setEditing('new'); setMessage(null) }} className="inline-flex items-center gap-1.5 border rounded-md px-2.5 py-1 text-sm cursor-pointer">
          <Plus size={13} aria-hidden="true" /> {noun} toevoegen
        </button>
      )}
    </div>
  )
}

function SupplierLine({ s }) {
  return (
    <>
      <div className="font-medium">{s.name}{s.supplies && <span className="font-normal text-slate-500"> – {s.supplies}</span>}</div>
      <div className="text-slate-600 flex flex-wrap gap-x-3">
        {s.contact_name && <span>{s.contact_name}</span>}
        {s.phone && <a className="text-blue-700 hover:underline" href={`tel:${s.phone.replace(/\s/g, '')}`}>{s.phone}</a>}
        {s.email && <a className="text-blue-700 hover:underline" href={`mailto:${s.email}`}>{s.email}</a>}
        {s.customer_number && <span>klantnr. {s.customer_number}</span>}
        {s.portal_url && <a className="text-blue-700 hover:underline inline-flex items-center gap-1" href={s.portal_url} target="_blank" rel="noopener noreferrer">Portaal <ExternalLink size={12} aria-hidden="true" /></a>}
      </div>
      {s.notes && <div className="text-slate-500">{s.notes}</div>}
    </>
  )
}

function RefLine({ r }) {
  return (
    <>
      <div className="font-medium flex items-center gap-1.5"><KeyRound size={13} className="text-slate-400" aria-hidden="true" />{r.name}</div>
      <div className="text-slate-600">
        {r.vault}{r.location ? ` › ${r.location}` : ''}
        {r.url && <> · <a className="text-blue-700 hover:underline inline-flex items-center gap-1" href={r.url} target="_blank" rel="noopener noreferrer">Openen in kluis <ExternalLink size={12} aria-hidden="true" /></a></>}
      </div>
      {r.notes && <div className="text-slate-500">{r.notes}</div>}
    </>
  )
}

const TABS = [
  ['gegevens', 'Netwerk & omgeving', Network],
  ['paginas', "Pagina's", FileText],
  ['leveranciers', 'Leveranciers', Truck],
  ['wachtwoorden', 'Wachtwoorden', KeyRound]
]

export function ClientDocsSection({ clientId }) {
  const { docs, setDocs, error, load } = useDocs(clientId)
  const [tab, setTab] = useState('gegevens')
  const counts = docs ? { paginas: docs.pages.length, leveranciers: docs.suppliers.length, wachtwoorden: docs.password_refs.length } : {}

  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="IT-documentatie">
      <h3 className="text-[15px] font-semibold mb-3">IT-documentatie</h3>
      {error && <p role="alert" className="text-sm text-red-700 mb-2">{error}</p>}
      {docs && (
        <>
          <div role="tablist" aria-label="Onderdelen documentatie" className="flex flex-wrap gap-1 border-b mb-4">
            {TABS.map(([id, label, tabIcon]) => { const TabIcon = tabIcon; return (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm -mb-px border-b-2 cursor-pointer ${tab === id ? 'border-blue-600 font-medium text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                <TabIcon size={14} aria-hidden="true" />{label}{counts[id] ? <span className="text-xs text-slate-400 tabular-nums">{counts[id]}</span> : null}
              </button>
            ) })}
          </div>
          <div role="tabpanel" aria-label={TABS.find(t => t[0] === tab)[1]}>
            {tab === 'gegevens' && <FieldsTab key={clientId} clientId={clientId} docs={docs} onSaved={setDocs} />}
            {tab === 'paginas' && <PagesTab key={clientId} clientId={clientId} docs={docs} onChanged={load} />}
            {tab === 'leveranciers' && (
              <ListTab key={clientId} items={docs.suppliers} fields={SUPPLIER_FIELDS} noun="Leverancier"
                collectionUrl={`/api/clients/${clientId}/suppliers`} itemUrl="/api/suppliers"
                emptyText="Nog geen leveranciers vastgelegd." onChanged={load} renderItem={s => <SupplierLine s={s} />} />
            )}
            {tab === 'wachtwoorden' && (
              <ListTab key={clientId} items={docs.password_refs} fields={REF_FIELDS} noun="Verwijzing" hint={NO_SECRETS}
                collectionUrl={`/api/clients/${clientId}/password-refs`} itemUrl="/api/password-refs"
                emptyText="Nog geen verwijzingen. Leg vast in welke kluis en map de wachtwoorden van deze klant staan."
                onChanged={load} renderItem={r => <RefLine r={r} />} />
            )}
          </div>
        </>
      )}
    </section>
  )
}

// Compacte, alleen-lezen versie bij een ticket van deze klant.
export function TicketClientDocs({ clientId, clientName, onOpenClient }) {
  const { docs, error } = useDocs(clientId)
  const [open, setOpen] = useState(false)
  if (error || !docs) return null
  const filled = DOC_FIELDS.filter(([key]) => docs.fields[key])
  const total = filled.length + docs.pages.length + docs.suppliers.length + docs.password_refs.length + (docs.fields.notes ? 1 : 0)

  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Documentatie van de klant">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-left cursor-pointer">
          <h3 className="text-[15px] font-semibold inline-flex items-center gap-2">
            <Network size={15} className="text-slate-500" aria-hidden="true" /> Documentatie {clientName}
            <span className="text-xs font-normal text-slate-500">{total ? `${total} onderdelen` : 'leeg'}</span>
          </h3>
        </button>
        <button type="button" onClick={() => onOpenClient?.(clientId)} className="text-sm text-blue-700 hover:underline cursor-pointer">Bij klant openen</button>
      </div>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          {!total && <p className="text-slate-500">Er is nog niets vastgelegd voor deze klant.</p>}
          {filled.length > 0 && (
            <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
              {filled.map(([key, label]) => (
                <div key={key} className="flex gap-2"><dt className="text-slate-500 w-32 shrink-0">{label}</dt><dd className="font-medium min-w-0 break-words">{docs.fields[key]}</dd></div>
              ))}
            </dl>
          )}
          {docs.fields.notes && <p className="whitespace-pre-wrap text-slate-700">{docs.fields.notes}</p>}
          {docs.password_refs.length > 0 && (
            <div>
              <h4 className="text-xs text-slate-500 mb-1">Wachtwoorden</h4>
              <ul className="space-y-1">{docs.password_refs.map(r => <li key={r.id}><RefLine r={r} /></li>)}</ul>
            </div>
          )}
          {docs.suppliers.length > 0 && (
            <div>
              <h4 className="text-xs text-slate-500 mb-1">Leveranciers</h4>
              <ul className="space-y-1.5">{docs.suppliers.map(s => <li key={s.id}><SupplierLine s={s} /></li>)}</ul>
            </div>
          )}
          {docs.pages.length > 0 && (
            <p className="text-slate-600">Pagina's: {docs.pages.map(p => p.title).join(', ')}</p>
          )}
        </div>
      )}
    </section>
  )
}
