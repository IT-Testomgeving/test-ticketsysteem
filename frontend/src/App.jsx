import { useEffect, useState } from 'react'
import SettingsPage from './SettingsPage.jsx'
import UsersPage from './UsersPage.jsx'
import { ROLE_LABELS } from './roles.js'
import { apiFetch } from './auth.js'
import TicketDetail from './TicketDetail.jsx'
import { formatDate } from './format.js'
import { isOverdue, slaBadge } from './sla.js'
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './settings.js'

const statuses = [
  'Open',
  'In behandeling',
  'Wacht op klant',
  'Opgelost',
  'Gesloten'
]

const pageTitles = {
  dashboard: 'Dashboard',
  tickets: 'Alle tickets',
  nieuw: 'Nieuw ticket',
  instellingen: 'Instellingen',
  gebruikers: 'Gebruikers'
}

// user is null op CT 101 (geen accountsysteem; daar regelt Nginx de toegang).
export default function App({ user = null, onSignOut }) {
  const isAdmin = user?.role === 'beheerder'
  const [users, setUsers] = useState([])
  const [openTicketId, setOpenTicketId] = useState(null)
  const [categories, setCategories] = useState([])
  const [category, setCategory] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [settings, setSettings] = useState(() => loadSettings(statuses))
  const [settingsSaveFailed, setSettingsSaveFailed] = useState(false)
  const [tickets, setTickets] = useState([])
  const [filter, setFilter] = useState(settings.defaultFilter)
  const [page, setPage] = useState(settings.startPage)
  const [search, setSearch] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState(settings.defaultPriority)
  const [error, setError] = useState('')
  const [editingTicket, setEditingTicket] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editPriority, setEditPriority] = useState('Normaal')
  const [savingEdit, setSavingEdit] = useState(false)


  async function loadTickets() {
    try {
      const response = await apiFetch('/api/tickets')
      if (!response.ok) throw new Error()
      setTickets(await response.json())
      setError('')
    } catch {
      setError('Kan tickets niet ophalen.')
    }
  }

  async function loadUsers() {
    if (!user) return
    try {
      const response = await apiFetch('/api/users')
      if (!response.ok) throw new Error()
      setUsers(await response.json())
    } catch {
      setError('Kan collega\'s niet ophalen.')
    }
  }

  async function loadCategories() {
    if (!user) return
    try {
      const response = await apiFetch('/api/categories')
      if (!response.ok) throw new Error()
      setCategories(await response.json())
    } catch {
      setError('Kan categorieën niet ophalen.')
    }
  }

  // Klok voor de deadline-labels (elke minuut bijwerken).
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])

  function nameOf(id) {
    if (!id) return null
    const found = users.find(u => u.id === id)
    return found ? (found.full_name || found.email) : 'onbekende collega'
  }

  async function assignTicket(id, assignedTo) {
    try {
      const response = await apiFetch(`/api/tickets/${id}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigned_to: assignedTo || null })
      })

      if (!response.ok) throw new Error()
      await loadTickets()
    } catch {
      setError('Toewijzen mislukt.')
    }
  }

  useEffect(() => {
    loadTickets()
    loadUsers()
    loadCategories()
  }, [])

  // Automatisch verversen (instelbaar op de pagina Instellingen)
  useEffect(() => {
    if (!settings.refreshSeconds) return

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadTickets()
        loadUsers()
      }
    }, settings.refreshSeconds * 1000)

    return () => clearInterval(timer)
  }, [settings.refreshSeconds])

  function updateSettings(changes) {
    const next = { ...settings, ...changes }
    setSettings(next)
    setSettingsSaveFailed(!saveSettings(next))

    if ('defaultFilter' in changes) setFilter(changes.defaultFilter)
    if ('defaultPriority' in changes && !title && !description) {
      setPriority(changes.defaultPriority)
    }
  }

  function resetSettings() {
    updateSettings({ ...DEFAULT_SETTINGS })
  }

  async function createTicket(e) {
    e.preventDefault()
    if (!title.trim()) return

    try {
      const response = await apiFetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(user ? { title, description, priority, category: category || null } : { title, description, priority })
      })

      if (!response.ok) throw new Error()

      setTitle('')
      setDescription('')
      setPriority(settings.defaultPriority)
      setCategory('')
      await loadTickets()
    } catch {
      setError('Ticket aanmaken mislukt.')
    }
  }

  async function changeStatus(id, status) {
    try {
      const response = await apiFetch(`/api/tickets/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      })

      if (!response.ok) throw new Error()
      await loadTickets()
    } catch {
      setError('Status wijzigen mislukt.')
    }
  }

  
  function startEditing(ticket) {
    setEditingTicket(ticket)
    setEditTitle(ticket.title)
    setEditDescription(ticket.description || '')
    setEditPriority(ticket.priority)
    setEditCategory(ticket.category || '')
    setError('')
  }

  async function saveEditedTicket(e) {
    e.preventDefault()

    if (!editingTicket || savingEdit) return

    setSavingEdit(true)

    try {
      const response = await apiFetch(
        `/api/tickets/${editingTicket.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            title: editTitle.trim(),
            description: editDescription,
            priority: editPriority,
            ...(user ? { category: editCategory || null } : {})
          })
        }
      )

      if (!response.ok) {
        throw new Error('Opslaan mislukt')
      }

      await loadTickets()
      setEditingTicket(null)
    } catch {
      setError('Ticket wijzigen mislukt.')
    } finally {
      setSavingEdit(false)
    }
  }

async function deleteTicket(id) {
    if (settings.confirmDelete && !window.confirm('Dit ticket verwijderen?')) return

    try {
      const response = await apiFetch(`/api/tickets/${id}`, {
        method: 'DELETE'
      })

      if (!response.ok) throw new Error()
      await loadTickets()
    } catch {
      setError('Ticket verwijderen mislukt.')
    }
  }

  const visibleTickets = tickets.filter(ticket => {
    const matchesStatus = filter === 'Alle' ||
      (filter === 'Te laat' ? isOverdue(ticket, now) : ticket.status === filter)
    const matchesSearch = `${ticket.title} ${ticket.description || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())

    return matchesStatus && matchesSearch
  })

  return (
    <div className="min-h-screen">

      {/* ICTmyday zijmenu */}
      <aside className="bg-[#101D35] text-white
                        md:fixed md:inset-y-0 md:left-0
                        md:w-60 p-5 z-20">

        <div className="mb-8">
          <div className="bg-white rounded-xl p-3">
            <img
              src="/ictmyday-logo.png"
              alt="ICTmyday"
              className="w-full h-auto"
            />
          </div>
          <p className="text-center text-xs text-slate-300 mt-3">
            IT Support
          </p>
        </div>

        <nav className="flex flex-wrap md:flex-col gap-2">

  {[
    ['dashboard', 'Dashboard'],
    ['tickets', 'Alle tickets'],
    ['nieuw', 'Nieuw ticket'],
    ['instellingen', 'Instellingen'],
    ...(isAdmin ? [['gebruikers', 'Gebruikers']] : [])
  ].map(([id, label]) => (
    <button
      key={id}
      type="button"
      onClick={() => setPage(id)}
      className={`text-left rounded-lg px-4 py-3 font-medium ${
        page === id
          ? 'bg-[#D4DF00] text-[#101D35]'
          : 'text-white hover:bg-slate-700'
      }`}
    >
      {label}
    </button>
  ))}

</nav>
 

        <div className="hidden md:block absolute bottom-6
                        text-xs text-slate-400">
          ICTmyday Tickets | Testomgeving
        </div>

      </aside>

      <header className="bg-[#101D35] px-6 py-5 shadow-lg md:ml-60">
  <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
    <div className="flex items-center gap-5">
      <div className="bg-white rounded-lg p-3">
        <img
          src="/ictmyday-logo.png"
          alt="ICTmyday"
          className="h-10 w-auto"
        />
      </div>

      <div>
        <h1 className="text-xl font-bold text-white">
          Ticketsysteem
        </h1>
        <p className="text-sm text-slate-300">
          ICTmyday | IT Support
        </p>
      </div>
    </div>

    <div className="flex items-center gap-4">
      {user && (
        <div className="text-right">
          <p className="text-sm font-semibold text-white">{user.full_name || user.email}</p>
          <p className="text-xs text-slate-300">{ROLE_LABELS[user.role]}</p>
        </div>
      )}

      {user && (
        <button
          type="button"
          onClick={onSignOut}
          className="border border-slate-400 text-white rounded-lg px-3 py-2 text-sm hover:bg-slate-700 cursor-pointer"
        >
          Uitloggen
        </button>
      )}

      <span className="hidden md:inline-block bg-[#D4DF00] text-[#101D35] px-4 py-2 rounded-lg text-sm font-bold">
        TESTOMGEVING
      </span>
    </div>
  </div>
</header>

      <main className="max-w-7xl mx-auto p-6 md:ml-60">

        <h2 id="dashboard" className="text-2xl font-bold mb-5">{pageTitles[page]}</h2>

        {page === 'dashboard' && (
        <div className={`grid grid-cols-2 md:grid-cols-4 gap-4 mb-8 ${user ? 'lg:grid-cols-7' : 'lg:grid-cols-6'}`}>
          {['Alle', ...statuses, ...(user ? ['Te laat'] : [])].map(status => (
            <button
              key={status}
              onClick={() => setFilter(status)}
              className={`rounded-xl p-4 shadow text-left cursor-pointer ${
                filter === status
                  ? (status === 'Te laat' ? 'bg-red-600 text-white' : 'bg-blue-600 text-white')
                  : status === 'Te laat' && tickets.some(t => isOverdue(t, now))
                    ? 'bg-red-50 text-red-800 ring-1 ring-red-300'
                    : 'bg-white text-slate-800'
              }`}
            >
              <div className="text-3xl font-bold">
                {status === 'Alle'
                  ? tickets.length
                  : status === 'Te laat'
                    ? tickets.filter(t => isOverdue(t, now)).length
                    : tickets.filter(t => t.status === status).length}
              </div>
              <div className="text-sm mt-2">{status}</div>
            </button>
          ))}
        </div>

        )}

        {error && (
          <p role="alert" className="bg-red-100 text-red-800 p-3 rounded mb-5">
            {error}
          </p>
        )}

        {page === 'instellingen' && (
          <SettingsPage
            settings={settings}
            onChange={updateSettings}
            onReset={resetSettings}
            statuses={statuses}
            ticketCount={tickets.length}
            saveFailed={settingsSaveFailed}
            user={user}
            categories={categories}
            onReloadCategories={loadCategories}
          />
        )}

        {page === 'gebruikers' && isAdmin && (
          <UsersPage currentUser={user} users={users} onReload={loadUsers} />
        )}

        <div className="grid lg:grid-cols-3 gap-6">

          {(page === 'dashboard' || page === 'nieuw') && (
          <section id="nieuw-ticket" className="bg-white rounded-xl shadow p-6">
            <h3 className="text-xl font-bold mb-5">Nieuw ticket</h3>

            <form onSubmit={createTicket} className="space-y-4">
              <input
                className="w-full border rounded-lg p-3"
                placeholder="Titel"
                aria-label="Titel"
                value={title}
                onChange={e => setTitle(e.target.value)}
                required
              />

              <textarea
                className="w-full border rounded-lg p-3"
                placeholder="Omschrijving"
                aria-label="Omschrijving"
                rows="4"
                value={description}
                onChange={e => setDescription(e.target.value)}
              />

              <select
                className="w-full border rounded-lg p-3"
                aria-label="Prioriteit"
                value={priority}
                onChange={e => setPriority(e.target.value)}
              >
                <option>Laag</option>
                <option>Normaal</option>
                <option>Hoog</option>
                <option>Kritiek</option>
              </select>

              {user && categories.length > 0 && (
                <select
                  className="w-full border rounded-lg p-3"
                  aria-label="Categorie"
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                >
                  <option value="">Categorie kiezen (optioneel)</option>
                  {categories.filter(c => c.active).map(c => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              )}

              <button className="w-full bg-blue-600 text-white rounded-lg p-3 font-bold cursor-pointer">
                Ticket aanmaken
              </button>
            </form>
          </section>

          )}

          {(page === 'dashboard' || page === 'tickets') && (
          <section id="tickets" className="lg:col-span-2 bg-white rounded-xl shadow p-6">
            <h3 className="text-xl font-bold mb-5">
              Tickets ({visibleTickets.length})
            </h3>

            <input
              className="w-full border rounded-lg p-3 mb-5"
              placeholder="Zoek tickets..."
              aria-label="Zoek tickets"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />

            <div className="space-y-4">
              {visibleTickets.map(ticket => (
                <article key={ticket.id} className="border rounded-xl p-4">
                  <div className="flex justify-between gap-3">
                    <div>
                      <span className="text-sm text-slate-500">
                        #{ticket.id}
                      </span>
                      {user ? (
                        <h4 className="font-bold">
                          <button
                            type="button"
                            onClick={() => setOpenTicketId(ticket.id)}
                            className="text-left hover:text-blue-700 hover:underline cursor-pointer"
                          >
                            {ticket.title}
                          </button>
                        </h4>
                      ) : (
                        <h4 className="font-bold">{ticket.title}</h4>
                      )}
                      <p className="text-slate-600 text-sm mt-2 whitespace-pre-wrap">
                        {ticket.description}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Aangemaakt {formatDate(ticket.created_at)}
                        {ticket.created_by && ` door ${nameOf(ticket.created_by)}`}
                        {ticket.updated_by && ticket.updated_at && (
                          <> · Laatst gewijzigd {formatDate(ticket.updated_at)} door {nameOf(ticket.updated_by)}</>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0 text-right">
                      <span className="text-sm font-semibold">{ticket.priority}</span>
                      {ticket.category && (
                        <span className="text-xs rounded-full bg-[#101D35]/10 text-[#101D35] px-2 py-1">
                          {ticket.category}
                        </span>
                      )}
                      {(() => {
                        const badge = slaBadge(ticket, now)
                        return badge && (
                          <span title={badge.title} className={`text-xs font-semibold rounded-full px-2 py-1 ${badge.tone}`}>
                            {badge.text}
                          </span>
                        )
                      })()}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 mt-4">
                    <select
                      className="border rounded-lg p-2"
                      aria-label={`Status ticket ${ticket.id}`}
                      value={ticket.status}
                      onChange={e => changeStatus(ticket.id, e.target.value)}
                    >
                      {statuses.map(status => (
                        <option key={status}>{status}</option>
                      ))}
                    </select>

                    {user && (
                      <select
                        className="border rounded-lg p-2"
                        aria-label={`Toegewezen aan, ticket ${ticket.id}`}
                        value={ticket.assigned_to || ''}
                        onChange={e => assignTicket(ticket.id, e.target.value)}
                      >
                        <option value="">Niet toegewezen</option>
                        {users
                          .filter(u => u.active || u.id === ticket.assigned_to)
                          .map(u => (
                            <option key={u.id} value={u.id}>
                              {u.full_name || u.email}{u.active ? '' : ' (geblokkeerd)'}
                            </option>
                          ))}
                      </select>
                    )}


                    {user && (
                      <button
                        type="button"
                        onClick={() => setOpenTicketId(ticket.id)}
                        className="border rounded-lg px-4 py-2 font-semibold cursor-pointer"
                      >
                        Details &amp; reacties
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startEditing(ticket)}
                      className="bg-[#D4DF00] text-[#101D35] rounded-lg px-4 py-2 font-semibold"
                    >
                      Bewerken
                    </button>

                    <button
                      onClick={() => deleteTicket(ticket.id)}
                      className="bg-red-50 text-red-700 rounded-lg px-4 cursor-pointer"
                    >
                      Verwijderen
                    </button>
                  </div>
                </article>
              ))}

              {visibleTickets.length === 0 && (
                <p className="text-slate-500">Geen tickets gevonden.</p>
              )}
            </div>
          </section>

          )}
        </div>
      </main>

      {openTicketId && user && (
        <TicketDetail
          ticketId={openTicketId}
          version={tickets.find(t => t.id === openTicketId)?.updated_at}
          user={user}
          users={users}
          onClose={() => setOpenTicketId(null)}
          onChanged={loadTickets}
        />
      )}

      {editingTicket && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-ticket-title"
            className="bg-white rounded-2xl shadow-2xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto"
          >
            <h2
              id="edit-ticket-title"
              className="text-2xl font-bold text-[#101D35] mb-5"
            >
              Ticket #{editingTicket.id} bewerken
            </h2>

            <form onSubmit={saveEditedTicket} className="space-y-4">

              <label className="block">
                <span className="font-semibold">Titel</span>
                <input
                  className="w-full border rounded-lg p-3 mt-1"
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  maxLength={200}
                  required
                />
              </label>

              <label className="block">
                <span className="font-semibold">Omschrijving</span>
                <textarea
                  className="w-full border rounded-lg p-3 mt-1"
                  rows={5}
                  maxLength={5000}
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value)}
                />
              </label>

              <label className="block">
                <span className="font-semibold">Prioriteit</span>
                <select
                  className="w-full border rounded-lg p-3 mt-1"
                  value={editPriority}
                  onChange={e => setEditPriority(e.target.value)}
                >
                  {['Laag', 'Normaal', 'Hoog', 'Kritiek'].map(p => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
                {user && editPriority !== editingTicket.priority && (
                  <span className="block text-xs text-slate-500 mt-1">
                    De deadline wordt opnieuw berekend vanaf het moment van aanmaken.
                  </span>
                )}
              </label>

              {user && (
                <label className="block">
                  <span className="font-semibold">Categorie</span>
                  <select
                    className="w-full border rounded-lg p-3 mt-1"
                    value={editCategory}
                    onChange={e => setEditCategory(e.target.value)}
                  >
                    <option value="">Geen categorie</option>
                    {categories
                      .filter(c => c.active || c.name === editingTicket.category)
                      .map(c => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                  </select>
                </label>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingTicket(null)}
                  className="flex-1 border rounded-lg p-3"
                >
                  Annuleren
                </button>

                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 bg-[#D4DF00] text-[#101D35] font-bold rounded-lg p-3 disabled:opacity-50"
                >
                  {savingEdit ? 'Opslaan...' : 'Wijzigingen opslaan'}
                </button>
              </div>

            </form>
          </section>
        </div>
      )}

    </div>
  )
}
