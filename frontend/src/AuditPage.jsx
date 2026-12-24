import { Fragment, useCallback, useEffect, useState } from 'react'
import { apiFetch, readError } from './auth.js'
import { formatDate } from './format.js'
import { ChevronRight } from './icons.js'

const ENTITIES = ['Klant', 'Contactpersoon', 'Contract', 'Strippenkaart', 'Licentie', 'Domein', 'Documentatie', 'Documentatiepagina', 'Leverancier',
  'Wachtwoordverwijzing', 'Categorie', 'Gebruiker', 'Vrije dag', 'Sjabloon', 'Terugkerende taak', 'Projectsjabloon']

// Leesbare namen voor velden; onbekende velden tonen we zoals ze heten.
const FIELD = {
  name: 'Naam', title: 'Titel', body: 'Inhoud', phone: 'Telefoon', email: 'E-mail', address: 'Adres', notes: 'Notities', active: 'Actief',
  client_number: 'Klantnummer', role: 'Rol', full_name: 'Naam', type: 'Soort', hourly_rate: 'Uurtarief', start_date: 'Startdatum', end_date: 'Einddatum',
  hours: 'Uren', price: 'Prijs', product: 'Product', supplier: 'Leverancier', quantity: 'Aantal', expires_on: 'Verloopt op', auto_renew: 'Verlengt automatisch',
  domain: 'Domein', registrar: 'Registrar', dns_host: 'DNS', ssl_check: 'SSL-controle', isp: 'Internetprovider', connection: 'Verbinding', ip_range: 'IP-reeks',
  gateway: 'Gateway', router: 'Router/firewall', wifi_name: 'Wifi-netwerk', mail_env: 'Mailomgeving', backup: 'Back-up', remote_access: 'Beheer op afstand',
  vault: 'Kluis', location: 'Locatie in kluis', url: 'Link', supplies: 'Levert', contact_name: 'Contactpersoon', customer_number: 'Klantnummer', portal_url: 'Portaal',
  priority: 'Prioriteit', category: 'Categorie', checklist: 'Checklist', day: 'Dag', label: 'Omschrijving', phases: 'Fasen', budget_hours: 'Budget (uren)',
  description: 'Omschrijving', hours_mode: 'Werktijden', response_minutes: 'Reactietijden', resolve_minutes: 'Oplostijden', sort_order: 'Volgorde', client_id: 'Klant'
}

const show = v => (v === null || v === undefined || v === '' ? '–' : typeof v === 'boolean' ? (v ? 'ja' : 'nee') : typeof v === 'object' ? JSON.stringify(v) : String(v))
const VERB_TONE = { aangemaakt: 'text-green-700', gewijzigd: 'text-blue-700', verwijderd: 'text-red-700' }

export default function AuditPage({ users, clients, nameOf }) {
  const [items, setItems] = useState([])
  const [more, setMore] = useState(false)
  const [filters, setFilters] = useState({ entity: '', actor: '', client_id: '' })
  const [open, setOpen] = useState(null)
  const [error, setError] = useState('')
  const clientName = id => clients.find(c => c.id === id)?.name

  const load = useCallback(async (before = null) => {
    try {
      const params = new URLSearchParams({ limit: '100' })
      for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v)
      if (before) params.set('before', before)
      const response = await apiFetch(`/api/audit?${params}`)
      if (!response.ok) throw new Error(await readError(response, 'Auditlog ophalen mislukt.'))
      const data = await response.json()
      setItems(list => (before ? [...list, ...data.items] : data.items))
      setMore(data.more)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [filters])
  useEffect(() => { load() }, [load])

  const set = key => e => setFilters({ ...filters, [key]: e.target.value })
  return (
    <section className="bg-white rounded-xl shadow p-4" aria-label="Auditlog">
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <label className="text-sm"><span className="block text-slate-600">Onderdeel</span>
          <select className="border rounded-md px-2.5 py-1.5" value={filters.entity} onChange={set('entity')}>
            <option value="">Alles</option>{ENTITIES.map(e => <option key={e}>{e}</option>)}
          </select>
        </label>
        <label className="text-sm"><span className="block text-slate-600">Collega</span>
          <select className="border rounded-md px-2.5 py-1.5" value={filters.actor} onChange={set('actor')}>
            <option value="">Iedereen</option>{users.map(u => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
          </select>
        </label>
        <label className="text-sm"><span className="block text-slate-600">Klant</span>
          <select className="border rounded-md px-2.5 py-1.5" value={filters.client_id} onChange={set('client_id')}>
            <option value="">Alle klanten</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-500 ml-auto max-w-sm">Wijzigingen in klanten, contracten, documentatie en instellingen. Tickets hebben hun eigen activiteit in het ticket.</p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700 mb-2">{error}</p>}
      {items.length ? (
        <div className="overflow-x-auto">
        <table className="data-table w-full text-[13px] min-w-[560px]">
          <thead><tr><th className="w-40">Wanneer</th><th className="w-36">Wie</th><th>Wat</th><th className="w-48">Klant</th></tr></thead>
          <tbody>
            {items.map(l => {
              const fields = Object.entries(l.changes || {})
              return (
                <Fragment key={l.id}>
                  <tr data-audit-row>
                    <td className="whitespace-nowrap tabular-nums text-slate-600">{formatDate(l.created_at)}</td>
                    <td>{l.actor_id ? nameOf(l.actor_id) : 'Onbekend'}</td>
                    <td>
                      <button type="button" disabled={!fields.length} onClick={() => setOpen(open === l.id ? null : l.id)} aria-expanded={open === l.id}
                        className="text-left inline-flex items-start gap-1 cursor-pointer disabled:cursor-default">
                        {fields.length > 0 && <ChevronRight size={14} aria-hidden="true" className={`mt-0.5 shrink-0 transition-transform ${open === l.id ? 'rotate-90' : ''}`} />}
                        <span>
                          {l.entity} <b className="font-medium">{l.label || `#${l.entity_id}`}</b> <span className={VERB_TONE[l.action]}>{l.action}</span>
                          {l.action === 'gewijzigd' && fields.length > 0 && <span className="text-slate-500"> ({fields.map(([k]) => FIELD[k] || k).join(', ')})</span>}
                        </span>
                      </button>
                    </td>
                    <td className="text-slate-600">{l.client_id ? clientName(l.client_id) || `#${l.client_id}` : '–'}</td>
                  </tr>
                  {open === l.id && (
                    <tr><td colSpan={4} className="bg-slate-50">
                      <table className="text-[13px] w-full max-w-3xl">
                        <thead><tr className="text-slate-500"><th className="text-left font-medium py-1 w-44">Veld</th><th className="text-left font-medium py-1">Was</th><th className="text-left font-medium py-1">Werd</th></tr></thead>
                        <tbody>
                          {fields.map(([k, [a, b]]) => (
                            <tr key={k} className="align-top border-t border-slate-200">
                              <td className="py-1 pr-3">{FIELD[k] || k}</td>
                              <td className="py-1 pr-3 text-slate-500 break-all">{show(a)}</td>
                              <td className="py-1 break-all">{show(b)}</td>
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
        !error && <p className="text-sm text-slate-500">Nog niets vastgelegd{filters.entity || filters.actor || filters.client_id ? ' met deze filters' : ''}.</p>
      )}
      {more && <button type="button" onClick={() => load(items.at(-1).id)} className="mt-3 border rounded-md px-3 py-1.5 text-sm cursor-pointer">Meer laden</button>}
    </section>
  )
}
