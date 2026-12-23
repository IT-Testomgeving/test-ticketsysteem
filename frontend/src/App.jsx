import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import SettingsPage from './SettingsPage.jsx'
import UsersPage from './UsersPage.jsx'
import { ROLE_LABELS } from './roles.js'
import { apiFetch, getAuthClient } from './auth.js'
import TicketDetail from './TicketDetail.jsx'
import { formatDate } from './format.js'
import { isOverdue, slaBadge, CLOSED_STATUSES } from './sla.js'
import UndoToast from './UndoToast.jsx'
import QuickLists from './QuickLists.jsx'
import KanbanBoard from './KanbanBoard.jsx'
import SavedViews from './SavedViews.jsx'
import InboxBell from './InboxBell.jsx'
import { loadPins, savePins, loadRecent, pushRecent } from './personal.js'
import { filterTickets, ticketsToCsv, EMPTY_FILTERS } from './ticketFilters.js'
import TicketToolbar from './TicketToolbar.jsx'
import BulkBar from './BulkBar.jsx'
import StatsPage from './StatsPage.jsx'
import ExpiringPage from './ExpiringPage.jsx'
import AgendaPage from './AgendaPage.jsx'
import CommandPalette, { ShortcutHelp } from './CommandPalette.jsx'
import { isTyping } from './search.js'
import ClientsPage from './ClientsPage.jsx'
import TimePage from './TimePage.jsx'
import AssetsPage from './AssetsPage.jsx'
import KnowledgePage from './KnowledgePage.jsx'
import RecurringPage from './RecurringPage.jsx'
import { formatMinutes } from './time.js'
import { DEFAULT_SETTINGS, loadSettings, saveSettings, applyAppearance, isDark } from './settings.js'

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
  mijn: 'Mijn tickets',
  klanten: 'Klanten',
  bord: 'Bord',
  agenda: 'Agenda',
  uren: 'Uren',
  inventaris: 'Inventaris',
  verloopt: 'Verloopt binnenkort',
  kennisbank: 'Kennisbank',
  terugkerend: 'Terugkerende taken',
  mijnmeldingen: 'Mijn meldingen',
  statistieken: 'Statistieken',
  instellingen: 'Instellingen',
  gebruikers: 'Gebruikers'
}

// user is null op CT 101 (geen accountsysteem; daar regelt Nginx de toegang).
export default function App({ user = null, onSignOut }) {
  const isAdmin = user?.role === 'beheerder'
  // Medewerkers (meldportaal) mogen tickets alleen indienen, lezen en erop reageren.
  const canManage = !user || user.role !== 'medewerker'
  const isPortal = user?.role === 'medewerker'
  const [users, setUsers] = useState([])
  const [openTicketId, setOpenTicketId] = useState(null)
  const [categories, setCategories] = useState([])
  const [clients, setClients] = useState([])
  const [assets, setAssets] = useState([])
  const [assetClient, setAssetClient] = useState('')
  const [openClient, setOpenClient] = useState(null)
  const [expiring, setExpiring] = useState([])
  const [templates, setTemplates] = useState([])
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [pins, setPins] = useState([])
  const [savedViews, setSavedViews] = useState([])
  const [timer, setTimer] = useState(null)
  const [inbox, setInbox] = useState({ items: [], unread: 0 })
  const lastNotified = useRef(null)
  const [recent, setRecent] = useState([])
  const [undoToast, setUndoToast] = useState(null)
  const [pendingDeletes, setPendingDeletes] = useState(() => new Set())
  const [helpOpen, setHelpOpen] = useState(false)
  const [templateId, setTemplateId] = useState('')
  const [checklistDraft, setChecklistDraft] = useState([])
  const [articles, setArticles] = useState([])
  const [openArticle, setOpenArticle] = useState(null)
  const [clientId, setClientId] = useState('')
  const [contactId, setContactId] = useState('')
  const [editClientId, setEditClientId] = useState('')
  const [editContactId, setEditContactId] = useState('')
  const [category, setCategory] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [selected, setSelected] = useState(() => new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [live, setLive] = useState(false)
  const reloadTimer = useRef(null)
  const [settings, setSettings] = useState(() => loadSettings(statuses))
  const [sort, setSort] = useState(settings.defaultSort)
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
      const data = await response.json()
      setTickets(data)
      setSelected(prev => {
        const ids = new Set(data.map(t => t.id))
        const next = new Set([...prev].filter(id => ids.has(id)))
        return next.size === prev.size ? prev : next
      })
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
      const data = await response.json()
      setUsers(Array.isArray(data) ? data : [])
    } catch {
      setError('Kan collega\'s niet ophalen.')
    }
  }

  async function loadExpiring() {
    try {
      const response = await apiFetch('/api/expiring?days=30')
      const data = response.ok ? await response.json() : null
      setExpiring(Array.isArray(data?.items) ? data.items : [])
    } catch {
      // Niet kritiek: het dashboard toont dan geen melding.
    }
  }

  async function loadClients() {
    if (!user) return
    try {
      const response = await apiFetch('/api/clients')
      if (!response.ok) throw new Error()
      const data = await response.json()
      setClients(Array.isArray(data) ? data : [])
    } catch {
      setError('Kan klanten niet ophalen.')
    }
  }

  async function loadAssets() {
    if (!user) return
    try {
      const response = await apiFetch('/api/assets')
      if (!response.ok) throw new Error()
      const data = await response.json()
      setAssets(Array.isArray(data) ? data : [])
    } catch {
      // Inventaris nog niet beschikbaar (SQL niet uitgevoerd): de rest werkt gewoon door.
      setAssets([])
    }
  }

  // Meldingen ophalen; nieuwe ongelezen meldingen ook als desktopmelding (als dat aan staat).
  async function loadInbox() {
    if (!user) return
    try {
      const response = await apiFetch('/api/inbox')
      const data = response.ok ? await response.json() : null
      if (!data || !Array.isArray(data.items)) return
      setInbox({ items: data.items, unread: data.unread || 0 })
      const maxId = data.items.reduce((m, n) => Math.max(m, n.id), 0)
      if (lastNotified.current !== null && settingsRef.current.desktopNotify && 'Notification' in window && Notification.permission === 'granted') {
        for (const n of data.items.filter(x => !x.read_at && x.id > lastNotified.current).reverse()) {
          const note = new Notification('ICTmyday tickets', { body: n.text, tag: `melding-${n.id}`, icon: '/ictmyday-logo.png' })
          note.onclick = () => { window.focus(); openNotification(n); note.close() }
        }
      }
      lastNotified.current = Math.max(lastNotified.current ?? 0, maxId)
    } catch {
      // Niet kritiek.
    }
  }

  async function openNotification(n) {
    if (n.ticket_id) setOpenTicketId(n.ticket_id)
    if (!n.read_at) {
      await apiFetch('/api/inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [n.id] }) })
      loadInbox()
    }
  }

  async function readAllNotifications() {
    await apiFetch('/api/inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true }) })
    loadInbox()
  }

  async function loadTimer() {
    if (!user) return
    try {
      const response = await apiFetch('/api/timer')
      const data = response.ok ? await response.json() : null
      setTimer(data?.timer ?? null)
    } catch {
      setTimer(null)
    }
  }

  async function loadViews() {
    if (!user) return
    try {
      const response = await apiFetch('/api/views')
      const data = response.ok ? await response.json() : []
      setSavedViews(Array.isArray(data) ? data : [])
    } catch {
      setSavedViews([])
    }
  }

  function applyView(v) {
    const c = v.config || {}
    setFilter(c.status || 'Alle')
    setSearch(c.search || '')
    setSort(c.sort || settings.defaultSort)
    setFilters({ ...EMPTY_FILTERS, ...(c.filters || {}) })
    if (c.layout && ['tickets', 'mijn'].includes(page)) updateSettings({ ticketView: c.layout })
  }

  async function saveView(name, shared) {
    const config = { status: filter, search, sort, filters, ...(['tickets', 'mijn'].includes(page) ? { layout: settings.ticketView } : {}) }
    const response = await apiFetch('/api/views', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, config, shared }) })
    if (!response.ok) return (await response.json().catch(() => ({}))).error || 'Opslaan mislukt.'
    await loadViews()
    setNotice(`Weergave "${name.trim()}" opgeslagen.`)
    return null
  }

  async function deleteView(v) {
    const response = await apiFetch(`/api/views/${v.id}`, { method: 'DELETE' })
    if (!response.ok) return setError('Weergave verwijderen mislukt.')
    await loadViews()
  }

  async function loadTemplates() {
    if (!user) return
    try {
      const response = await apiFetch('/api/templates')
      const data = response.ok ? await response.json() : []
      setTemplates(Array.isArray(data) ? data : [])
    } catch {
      setTemplates([])
    }
  }

  function applyTemplate(id) {
    setTemplateId(id)
    const t = templates.find(x => String(x.id) === id)
    if (!t) { setChecklistDraft([]); return }
    setTitle(t.title || '')
    setDescription(t.body || '')
    if (t.priority) setPriority(t.priority)
    setCategory(t.category || '')
    setChecklistDraft(t.checklist || [])
  }

  async function loadArticles() {
    if (!user) return
    try {
      const response = await apiFetch('/api/kb')
      if (!response.ok) throw new Error()
      const data = await response.json()
      setArticles(Array.isArray(data) ? data : [])
    } catch {
      setArticles([])
    }
  }

  function clientName(id) {
    return clients.find(c => c.id === id)?.name || null
  }

  function contactOf(clientIdValue, id) {
    return clients.find(c => c.id === clientIdValue)?.contacts.find(x => x.id === id) || null
  }

  function startTicketForClient(id) {
    setClientId(String(id))
    setContactId('')
    setPage('nieuw')
  }

  async function loadCategories() {
    if (!user) return
    try {
      const response = await apiFetch('/api/categories')
      if (!response.ok) throw new Error()
      const data = await response.json()
      setCategories(Array.isArray(data) ? data : [])
    } catch {
      setError('Kan categorieën niet ophalen.')
    }
  }

  // Live verversen: luistert op het privé-kanaal 'tickets' naar seintjes van de API.
  useEffect(() => {
    const client = getAuthClient()
    if (!user || !client) return
    let channel = null
    let cancelled = false

    async function connect() {
      const { data } = await client.auth.getSession()
      if (cancelled || !data?.session) return
      await client.realtime.setAuth(data.session.access_token)

      channel = client
        .channel('tickets', { config: { private: true } })
        .on('broadcast', { event: 'changed' }, () => {
          // Meerdere seintjes kort na elkaar (bijv. bulkacties) bundelen.
          clearTimeout(reloadTimer.current)
          reloadTimer.current = setTimeout(() => {
            loadTickets()
            loadUsers()
          }, 400)
        })
        .subscribe(status => setLive(status === 'SUBSCRIBED'))
    }

    connect().catch(() => setLive(false))

    return () => {
      cancelled = true
      clearTimeout(reloadTimer.current)
      setLive(false)
      if (channel) client.removeChannel(channel)
    }
  }, [user?.id])

  // Link uit een e-mail (#ticket-123) opent het ticket direct.
  useEffect(() => {
    if (!user) return
    function openFromHash() {
      const match = /^#ticket-(\d+)$/.exec(window.location.hash)
      // Snelkoppelingen van de geïnstalleerde app: #nieuw, #mijn, ...
      const pageMatch = /^#([a-z]+)$/.exec(window.location.hash)
      if (!match && !(pageMatch && pageTitles[pageMatch[1]])) return
      if (match) setOpenTicketId(Number(match[1]))
      else setPage(pageMatch[1])
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    openFromHash()
    window.addEventListener('hashchange', openFromHash)
    return () => window.removeEventListener('hashchange', openFromHash)
  }, [user?.id])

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

  // Kale API-aanroepen (ook gebruikt voor ongedaan maken). Geven true terug bij succes.
  async function sendJson(url, method, body) {
    try {
      const response = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      return response.ok
    } catch {
      return false
    }
  }
  const sendAssign = (id, assignedTo) => sendJson(`/api/tickets/${id}/assign`, 'PATCH', { assigned_to: assignedTo || null })
  const sendStatus = (id, status) => sendJson(`/api/tickets/${id}/status`, 'PATCH', { status })

  // Toont "Ongedaan maken". Een vorige melding met een uitgestelde actie (verwijderen) wordt eerst afgerond.
  function showUndo(text, undo, commit) {
    setUndoToast(previous => {
      if (previous?.commit) previous.commit()
      return { id: Date.now() + Math.random(), text, undo, commit, expiresAt: Date.now() + 10000 }
    })
  }
  async function runUndo(toast) {
    setUndoToast(current => (current?.id === toast.id ? null : current))
    await toast.undo()
    await loadTickets()
    setNotice('Ongedaan gemaakt.')
  }
  const expireUndo = useCallback(toast => {
    setUndoToast(current => {
      if (current?.id !== toast.id) return current
      toast.commit?.()
      return null
    })
  }, [])

  async function assignTicket(id, assignedTo) {
    const before = tickets.find(t => t.id === id)?.assigned_to ?? null
    if (!(await sendAssign(id, assignedTo))) return setError('Toewijzen mislukt.')
    await loadTickets()
    showUndo(`#${id} ${assignedTo ? `toegewezen aan ${nameOf(assignedTo)}` : 'niet meer toegewezen'}`, () => sendAssign(id, before))
  }

  // Pak op: aan mij toewijzen en (als hij nog Open is) In behandeling zetten.
  async function pickUp(ticket) {
    const before = { assigned_to: ticket.assigned_to ?? null, status: ticket.status }
    const ok = (await sendAssign(ticket.id, user.id)) && (ticket.status !== 'Open' || await sendStatus(ticket.id, 'In behandeling'))
    await loadTickets()
    if (!ok) return setError('Oppakken mislukt.')
    showUndo(`#${ticket.id} opgepakt`, async () => {
      if (before.status !== 'Open' || ticket.status === 'Open') await sendStatus(ticket.id, before.status)
      await sendAssign(ticket.id, before.assigned_to)
    })
  }

  function togglePin(id) {
    setPins(current => {
      const next = current.includes(id) ? current.filter(x => x !== id) : [id, ...current]
      savePins(user?.id, next)
      return next
    })
  }

  useEffect(() => {
    loadTickets()
    loadUsers()
    loadCategories()
    loadClients()
    loadAssets()
    loadArticles()
    loadTemplates()
    loadViews()
    loadTimer()
    loadInbox()
    if (user) loadExpiring()
  }, [])

  // Automatisch verversen (instelbaar op de pagina Instellingen)
  useEffect(() => {
    if (!settings.refreshSeconds) return

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadTickets()
        loadUsers()
        loadClients()
        loadInbox()
        if (user) loadExpiring()
      }
    }, settings.refreshSeconds * 1000)

    return () => clearInterval(timer)
  }, [settings.refreshSeconds])

  const settingsRef = useRef(settings)
  settingsRef.current = settings

  // Thema, compact en lettergrootte toepassen; bij 'systeem' meebewegen met het apparaat.
  useEffect(() => {
    applyAppearance(settings)
    if (settings.theme !== 'systeem' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyAppearance(settings)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [settings])

  function updateSettings(changes) {
    const next = { ...settings, ...changes }
    setSettings(next)
    setSettingsSaveFailed(!saveSettings(next))

    if ('defaultFilter' in changes) setFilter(changes.defaultFilter)
    if ('defaultSort' in changes) setSort(changes.defaultSort)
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
        body: JSON.stringify(user
          ? { title, description, priority, category: category || null, client_id: clientId ? Number(clientId) : null, contact_id: contactId ? Number(contactId) : null, checklist: checklistDraft }
          : { title, description, priority })
      })

      if (!response.ok) throw new Error()

      setTitle('')
      setDescription('')
      setPriority(settings.defaultPriority)
      setCategory('')
      setClientId('')
      setContactId('')
      setTemplateId('')
      setChecklistDraft([])
      await loadTickets()
    } catch {
      setError('Ticket aanmaken mislukt.')
    }
  }

  async function changeStatus(id, status) {
    const before = tickets.find(t => t.id === id)?.status
    if (!(await sendStatus(id, status))) return setError('Status wijzigen mislukt.')
    await loadTickets()
    if (before && before !== status) showUndo(`#${id} → ${status}`, () => sendStatus(id, before))
  }

  
  function startEditing(ticket) {
    setEditingTicket(ticket)
    setEditTitle(ticket.title)
    setEditDescription(ticket.description || '')
    setEditPriority(ticket.priority)
    setEditCategory(ticket.category || '')
    setEditClientId(ticket.client_id ? String(ticket.client_id) : '')
    setEditContactId(ticket.contact_id ? String(ticket.contact_id) : '')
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
            ...(user ? {
              category: editCategory || null,
              client_id: editClientId ? Number(editClientId) : null,
              contact_id: editContactId ? Number(editContactId) : null
            } : {})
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

  // Verwijderen gebeurt pas na 10 seconden; tot dan kun je het ongedaan maken.
  function deleteLater(ids, text) {
    setPendingDeletes(current => new Set([...current, ...ids]))
    const release = () => setPendingDeletes(current => new Set([...current].filter(x => !ids.includes(x))))
    let done = false
    showUndo(text, async () => { done = true; release() }, async () => {
      if (done) return
      done = true
      let failed = 0
      for (const id of ids) {
        try {
          const response = await apiFetch(`/api/tickets/${id}`, { method: 'DELETE', keepalive: true })
          if (!response.ok) failed++
        } catch {
          failed++
        }
      }
      await loadTickets()
      release()
      if (failed) setError(`Verwijderen: ${failed} van ${ids.length} tickets mislukt.`)
    })
  }

  function deleteTicket(id) {
    if (settings.confirmDelete && !window.confirm('Dit ticket verwijderen? Je kunt het nog 10 seconden ongedaan maken.')) return
    deleteLater([id], `Ticket #${id} verwijderd`)
  }

  const navItems = [
    ['dashboard', 'Dashboard'],
    ['tickets', 'Alle tickets'],
    ...(user ? [['mijn', isPortal ? 'Mijn meldingen' : 'Mijn tickets'], ['bord', 'Bord'], ['klanten', 'Klanten'], ['agenda', 'Agenda'], ['inventaris', 'Inventaris'], ['verloopt', 'Verloopt'], ['uren', 'Uren'], ['kennisbank', 'Kennisbank'], ['terugkerend', 'Terugkerend']] : []),
    ['nieuw', isPortal ? 'Nieuwe melding' : 'Nieuw ticket'],
    ...(user && user.role !== 'medewerker' ? [['statistieken', 'Statistieken']] : []),
    ['instellingen', 'Instellingen'],
    ...(isAdmin ? [['gebruikers', 'Gebruikers']] : [])
  ]

  const visibleTickets = filterTickets(
    tickets.filter(t => !pendingDeletes.has(t.id)),
    {
      status: filter,
      search,
      filters: page === 'mijn' ? { ...filters, view: isPortal ? 'aangemaakt' : 'mij' } : filters,
      sort
    },
    { userId: user?.id, now, clientName }
  )

  const searchData = useMemo(() => ({
    tickets, clients, assets, articles,
    pages: navItems.map(([id, label]) => ({ id, label, keywords: [pageTitles[id]] }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [tickets, clients, assets, articles, user])

  // Persoonlijke lijstjes laden zodra bekend is wie er ingelogd is.
  useEffect(() => {
    if (!user) return
    setPins(loadPins(user.id))
    setRecent(loadRecent(user.id))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])
  useEffect(() => {
    if (user && openTicketId) setRecent(pushRecent(user.id, { kind: 'ticket', id: openTicketId }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTicketId, user?.id])
  // Venster dicht met een openstaande verwijdering: dan meteen uitvoeren.
  useEffect(() => {
    const flush = () => undoToast?.commit?.()
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [undoToast])

  function selectSearchResult(r) {
    setPaletteOpen(false)
    if (r.kind === 'ticket') setOpenTicketId(r.id)
    if (r.kind === 'klant') { setOpenTicketId(null); setOpenClient({ id: r.id, n: Date.now() }); setPage('klanten') }
    if (r.kind === 'apparaat') { setOpenTicketId(null); setAssetClient(r.client_id ? String(r.client_id) : ''); setPage('inventaris') }
    if (r.kind === 'artikel') { setOpenTicketId(null); setOpenArticle(r.id); setPage('kennisbank') }
    if (r.kind === 'pagina') { setOpenTicketId(null); setPage(r.id) }
  }

  // Sneltoetsen (zie CommandPalette.jsx voor de lijst). Refs zodat de listener niet steeds opnieuw hoeft.
  const keyState = useRef({})
  keyState.current = { paletteOpen, helpOpen, openTicketId, visibleTickets, navIds: navItems.map(([id]) => id) }
  useEffect(() => {
    let pendingG = 0
    function onKey(e) {
      const st = keyState.current
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setHelpOpen(false)
        setPaletteOpen(open => !open)
        return
      }
      if (st.paletteOpen || e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return
      if (st.helpOpen) { if (e.key === 'Escape' || e.key === '?') setHelpOpen(false); return }

      const key = e.key.toLowerCase()
      if (Date.now() - pendingG < 1500) {
        pendingG = 0
        const target = { d: 'dashboard', t: 'tickets', m: 'mijn', k: 'klanten' }[key]
        if (target && st.navIds.includes(target)) { e.preventDefault(); setOpenTicketId(null); setPage(target) }
        return
      }
      if (e.key === '/') { e.preventDefault(); setPaletteOpen(true); return }
      if (e.key === '?') { e.preventDefault(); setHelpOpen(true); return }

      if (st.openTicketId) {
        const list = st.visibleTickets
        const index = list.findIndex(t => t.id === st.openTicketId)
        if ((key === 'j' || key === 'k') && index !== -1) {
          const next = list[index + (key === 'j' ? 1 : -1)]
          if (next) { e.preventDefault(); setOpenTicketId(next.id) }
          return
        }
        if (key === 'r') {
          const box = document.querySelector('[aria-label="Reageren"]')
          if (box) { e.preventDefault(); box.focus() }
          return
        }
        return
      }
      if (key === 'g') { pendingG = Date.now(); return }
      if (key === 'n') {
        e.preventDefault()
        setPage('nieuw')
        setTimeout(() => document.querySelector('[aria-label="Titel"]')?.focus(), 50)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Bord: eigen pagina, of de wisselknop Lijst/Bord op Alle tickets en Mijn tickets.
  const showBoard = Boolean(user) && (page === 'bord' || (['tickets', 'mijn'].includes(page) && settings.ticketView === 'bord'))
  const boardTickets = filterTickets(
    tickets.filter(t => !pendingDeletes.has(t.id)),
    { status: 'Alle', search, filters: page === 'mijn' ? { ...filters, view: 'mij' } : filters, sort: 'prioriteit' },
    { userId: user?.id, now, clientName }
  )

  // Verplaatsen op het bord: status en/of toewijzing, met ongedaan maken.
  async function moveTicket(ticket, status, assignedTo) {
    const before = { status: ticket.status, assigned_to: ticket.assigned_to ?? null }
    let ok = true
    if ((ticket.assigned_to ?? null) !== assignedTo) ok = await sendAssign(ticket.id, assignedTo)
    if (ok && ticket.status !== status) ok = await sendStatus(ticket.id, status)
    await loadTickets()
    if (!ok) return setError('Verplaatsen mislukt.')
    showUndo(`#${ticket.id} → ${status}${before.assigned_to !== assignedTo ? ` (${assignedTo ? nameOf(assignedTo) : 'niet toegewezen'})` : ''}`, async () => {
      if (ticket.status !== status) await sendStatus(ticket.id, before.status)
      if (before.assigned_to !== assignedTo) await sendAssign(ticket.id, before.assigned_to)
    })
  }

  const myOpenCount = user
    ? tickets.filter(t =>
        (isPortal ? t.created_by === user.id : t.assigned_to === user.id) &&
        !['Opgelost', 'Gesloten'].includes(t.status)).length
    : 0

  function toggleSelected(id) {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const allVisibleSelected = visibleTickets.length > 0 && visibleTickets.every(t => selected.has(t.id))

  function toggleAllVisible() {
    setSelected(prev => {
      const next = new Set(prev)
      if (allVisibleSelected) visibleTickets.forEach(t => next.delete(t.id))
      else visibleTickets.forEach(t => next.add(t.id))
      return next
    })
  }

  // Voert een actie uit voor elk geselecteerd ticket (via de gewone API-routes,
  // zodat controles en het activiteitenlog hetzelfde blijven).
  async function runBulk(label, makeRequest, undo) {
    const ids = [...selected]
    if (!ids.length) return
    setBulkBusy(true)
    setNotice('')
    let failed = 0

    for (const id of ids) {
      try {
        const [url, options] = makeRequest(id)
        const response = await apiFetch(url, options)
        if (!response.ok) failed++
      } catch {
        failed++
      }
    }

    await loadTickets()
    setBulkBusy(false)
    if (failed) {
      setError(`${label}: ${failed} van ${ids.length} tickets mislukt.`)
    } else {
      setNotice(`${label}: ${ids.length} ${ids.length === 1 ? 'ticket' : 'tickets'} bijgewerkt.`)
      setSelected(new Set())
    }
    if (undo && failed < ids.length) showUndo(`${label}: ${ids.length - failed} ${ids.length - failed === 1 ? 'ticket' : 'tickets'}`, undo)
  }

  // Oude waarden van de geselecteerde tickets, om bulkacties terug te draaien.
  function snapshot(key) {
    return [...selected].map(id => [id, tickets.find(t => t.id === id)?.[key] ?? null])
  }

  function bulkStatus(status) {
    const before = snapshot('status')
    runBulk(`Status "${status}"`, id => [`/api/tickets/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    }], async () => { for (const [id, s] of before) if (s && s !== status) await sendStatus(id, s) })
  }

  function bulkAssign(assignedTo) {
    const before = snapshot('assigned_to')
    runBulk(assignedTo ? `Toegewezen aan ${nameOf(assignedTo)}` : 'Toewijzing verwijderd', id => [
      `/api/tickets/${id}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigned_to: assignedTo })
      }], async () => { for (const [id, a] of before) if (a !== assignedTo) await sendAssign(id, a) })
  }

  function bulkDelete() {
    const ids = [...selected]
    if (!window.confirm(`${ids.length} ${ids.length === 1 ? 'ticket' : 'tickets'} verwijderen? Je kunt het nog 10 seconden ongedaan maken.`)) return
    setSelected(new Set())
    deleteLater(ids, `${ids.length} ${ids.length === 1 ? 'ticket' : 'tickets'} verwijderd`)
  }

  function exportCsv() {
    const csv = ticketsToCsv(visibleTickets, nameOf, { clientName, contactName: t => contactOf(t.client_id, t.contact_id)?.name || '' })
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `tickets-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="min-h-screen">

      {/* ICTmyday zijmenu */}
      <aside className="app-sidebar bg-[#101D35] text-white
                        md:fixed md:inset-y-0 md:left-0
                        md:w-60 p-5 z-20 md:flex md:flex-col md:overflow-y-auto">

        {/* Telefoon: menu inklapbaar */}
        <div className="md:hidden flex items-center justify-between gap-3">
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="hoofdmenu"
            onClick={() => setMenuOpen(o => !o)}
            className="flex items-center gap-2 rounded-lg border border-slate-500 px-4 py-2 font-semibold cursor-pointer"
          >
            {menuOpen ? '✕' : '☰'} Menu
          </button>
          <span className="font-semibold truncate">{pageTitles[page]}</span>
        </div>

        <div className="mb-8 hidden md:block">
          <div className="logo-box bg-white rounded-xl p-3">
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

        <nav id="hoofdmenu" aria-label="Hoofdmenu" className={`${menuOpen ? 'flex' : 'hidden'} md:flex flex-col gap-1 md:gap-2 mt-4 md:mt-0`}>

  {navItems.map(([id, label]) => (
    <button
      key={id}
      type="button"
      onClick={() => { setPage(id); setMenuOpen(false) }}
      className={`flex items-center justify-between gap-2 text-left rounded-lg px-4 py-3 md:py-2.5 font-medium ${
        page === id
          ? 'bg-[#D4DF00] text-[#101D35]'
          : 'text-white hover:bg-slate-700'
      }`}
    >
      {label}
      {id === 'mijn' && myOpenCount > 0 && (
        <span className="text-xs font-bold rounded-full bg-white/90 text-[#101D35] px-2 py-0.5">{myOpenCount}</span>
      )}
    </button>
  ))}

</nav>
 

        <div className="hidden md:block mt-auto pt-6
                        text-xs text-slate-400">
          ICTmyday Tickets | Testomgeving
        </div>

      </aside>

      <header className="app-header bg-[#101D35] px-4 md:px-6 py-3 md:py-5 shadow-lg md:ml-60">
  <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
    <div className="flex items-center gap-5 min-w-0">
      <div className="logo-box bg-white rounded-lg p-3 hidden md:block">
        <img
          src="/ictmyday-logo.png"
          alt="ICTmyday"
          className="h-10 w-auto"
        />
      </div>

      <div>
        <h1 className="text-lg md:text-xl font-bold text-white truncate">
          Ticketsysteem
        </h1>
        <p className="text-sm text-slate-300 hidden md:block">
          ICTmyday | IT Support
        </p>
      </div>
    </div>

    <div className="flex items-center gap-2 md:gap-4 shrink-0">
      {user && (
        <span
          className={`hidden sm:flex items-center gap-1.5 text-xs ${live ? 'text-green-300' : 'text-slate-400'}`}
          title={live ? 'Wijzigingen van collega\'s verschijnen direct' : 'Niet live verbonden; de lijst ververst automatisch volgens je instellingen'}
        >
          <span className={`h-2 w-2 rounded-full ${live ? 'bg-green-400' : 'bg-slate-500'}`} aria-hidden="true" />
          {live ? 'Live' : 'Niet live'}
        </span>
      )}

      {user && <InboxBell items={inbox.items} unread={inbox.unread} onOpen={openNotification} onReadAll={readAllNotifications} />}

      <button
        type="button"
        aria-label={isDark(settings.theme) ? 'Lichte modus' : 'Donkere modus'}
        title={isDark(settings.theme) ? 'Lichte modus' : 'Donkere modus'}
        onClick={() => updateSettings({ theme: isDark(settings.theme) ? 'licht' : 'donker' })}
        className="border border-slate-500 text-slate-200 rounded-lg w-10 h-10 flex items-center justify-center hover:bg-slate-700 cursor-pointer"
      >
        {isDark(settings.theme) ? '☀️' : '🌙'}
      </button>

      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        className="flex items-center gap-2 border border-slate-500 text-slate-200 rounded-lg px-3 py-2 text-sm hover:bg-slate-700 cursor-pointer"
        title="Overal zoeken (Ctrl+K)"
      >
        🔍 <span className="hidden sm:inline">Zoeken</span> <kbd className="hidden sm:inline rounded bg-slate-700 px-1.5 text-xs">Ctrl K</kbd>
      </button>

      {user && (
        <div className="text-right hidden sm:block">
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

        <h2 id="dashboard" className="text-2xl font-bold mb-5">
          {isPortal && page === 'mijn' ? 'Mijn meldingen' : isPortal && page === 'nieuw' ? 'Nieuwe melding' : pageTitles[page]}
        </h2>

        {page === 'dashboard' && user && (
          <QuickLists
            pins={pins}
            recent={recent}
            tickets={tickets}
            clients={clients}
            onOpenTicket={setOpenTicketId}
            onOpenClient={id => { setOpenClient({ id, n: Date.now() }); setPage('klanten') }}
            onUnpin={togglePin}
          />
        )}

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

        {page === 'dashboard' && user && expiring.length > 0 && (
          <button
            type="button"
            onClick={() => setPage('verloopt')}
            className="w-full mb-6 text-left rounded-xl p-4 shadow bg-amber-50 text-amber-900 ring-1 ring-amber-300 cursor-pointer"
          >
            <b>{expiring.length} {expiring.length === 1 ? 'zaak verloopt' : 'zaken verlopen'} binnen 30 dagen of {expiring.length === 1 ? 'is' : 'zijn'} al verlopen</b>
            <span className="block text-sm">
              {expiring.slice(0, 3).map(i => `${i.label}${i.client_name ? ` (${i.client_name})` : ''}`).join(' · ')}
              {expiring.length > 3 ? ` · en ${expiring.length - 3} meer` : ''} — bekijken
            </span>
          </button>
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
            templates={templates}
            onReloadTemplates={loadTemplates}
          />
        )}

        {page === 'klanten' && user && (
          <ClientsPage
            key={openClient ? `open-${openClient.n}` : 'klanten'}
            initialSelected={openClient?.id ?? null}
            onViewClient={id => user && setRecent(pushRecent(user.id, { kind: 'klant', id }))}
            assets={assets}
            onOpenAssets={id => { setAssetClient(String(id)); setPage('inventaris') }}
            clients={clients}
            tickets={tickets}
            onReload={loadClients}
            onOpenTicket={setOpenTicketId}
            onNewTicket={startTicketForClient}
            nameOf={nameOf}
            isAdmin={isAdmin}
          />
        )}

        {page === 'agenda' && user && (
          <AgendaPage user={user} users={users} tickets={tickets} clients={clients} onOpenTicket={setOpenTicketId} onChanged={loadTickets} />
        )}

        {page === 'verloopt' && user && (
          <ExpiringPage onOpenClient={id => { setOpenClient({ id, n: Date.now() }); setPage('klanten') }} />
        )}

        {page === 'inventaris' && user && (
          <AssetsPage assets={assets} clients={clients} onReload={loadAssets} onOpenTicket={setOpenTicketId} initialClient={assetClient} />
        )}

        {page === 'terugkerend' && user && (
          <RecurringPage clients={clients} categories={categories} users={users} nameOf={nameOf}
            onTicketsChanged={loadTickets} onOpenTicket={setOpenTicketId} />
        )}

        {page === 'kennisbank' && user && (
          <KnowledgePage articles={articles} categories={categories} user={user} nameOf={nameOf}
            onReload={loadArticles} openId={openArticle} onOpened={() => setOpenArticle(null)} />
        )}

        {page === 'uren' && user && (
          <TimePage clients={clients} users={users} nameOf={nameOf} clientName={clientName} onOpenTicket={setOpenTicketId} />
        )}

        {page === 'statistieken' && user && (
          <StatsPage tickets={tickets} categories={categories} nameOf={nameOf} clientName={clientName} />
        )}

        {page === 'gebruikers' && isAdmin && (
          <UsersPage currentUser={user} users={users} onReload={loadUsers} />
        )}

        <div className="grid lg:grid-cols-3 gap-6">

          {(page === 'dashboard' || page === 'nieuw') && (
          <section id="nieuw-ticket" className="bg-white rounded-xl shadow p-6">
            <h3 className="text-xl font-bold mb-5">Nieuw ticket</h3>

            <form onSubmit={createTicket} className="space-y-4">
              {user && templates.some(t => t.type === 'ticket') && (
                <select className="w-full border rounded-lg p-3 bg-slate-50" aria-label="Sjabloon" value={templateId} onChange={e => applyTemplate(e.target.value)}>
                  <option value="">Sjabloon gebruiken (optioneel)...</option>
                  {templates.filter(t => t.type === 'ticket').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              )}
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
                {!isPortal && <option>Kritiek</option>}
              </select>

              {user && (
                <select
                  className="w-full border rounded-lg p-3"
                  aria-label="Klant"
                  value={clientId}
                  onChange={e => { setClientId(e.target.value); setContactId('') }}
                >
                  <option value="">Klant kiezen...</option>
                  {clients.filter(c => c.active).map(c => (
                    <option key={c.id} value={c.id}>{c.name}{c.client_number ? ` (#${c.client_number})` : ''}</option>
                  ))}
                </select>
              )}

              {user && clientId && (
                <select
                  className="w-full border rounded-lg p-3"
                  aria-label="Contactpersoon"
                  value={contactId}
                  onChange={e => setContactId(e.target.value)}
                >
                  <option value="">Contactpersoon (optioneel)</option>
                  {(clients.find(c => String(c.id) === clientId)?.contacts || []).map(c => (
                    <option key={c.id} value={c.id}>{c.name}{c.role ? ` – ${c.role}` : ''}</option>
                  ))}
                </select>
              )}

              {user && checklistDraft.length > 0 && (
                <div className="border rounded-lg p-3 text-sm bg-slate-50">
                  <div className="flex justify-between gap-2">
                    <b>Checklist ({checklistDraft.length} stappen)</b>
                    <button type="button" onClick={() => setChecklistDraft([])} className="text-slate-500 underline cursor-pointer">Weghalen</button>
                  </div>
                  <ul className="list-disc ml-5 mt-1 text-slate-700">{checklistDraft.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>
              )}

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

          {['dashboard', 'tickets', 'mijn', 'bord'].includes(page) && (
          <section id="tickets" className={`${page === 'dashboard' ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white rounded-xl shadow p-6`}>
            <div className="flex items-center justify-between gap-3 mb-5">
              <h3 className="text-xl font-bold">
                Tickets ({showBoard ? boardTickets.length : visibleTickets.length})
              </h3>
              {user && ['tickets', 'mijn'].includes(page) && (
                <div className="flex rounded-lg border overflow-hidden text-sm" role="group" aria-label="Weergave lijst of bord">
                  {[['lijst', 'Lijst'], ['bord', 'Bord']].map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={settings.ticketView === id} onClick={() => updateSettings({ ticketView: id })}
                      className={`px-3 py-1.5 cursor-pointer ${settings.ticketView === id ? 'bg-[#101D35] text-white' : ''}`}>{label}</button>
                  ))}
                </div>
              )}
              {filter !== 'Alle' && (
                <button
                  type="button"
                  onClick={() => setFilter('Alle')}
                  className="text-sm rounded-full bg-blue-50 text-blue-800 px-3 py-1 cursor-pointer"
                >
                  Status: {filter} ×
                </button>
              )}
            </div>

            {user && page !== 'dashboard' && (
              <SavedViews
                views={savedViews}
                current={{ status: filter, search, sort, filters, ...(['tickets', 'mijn'].includes(page) ? { layout: settings.ticketView } : {}) }}
                isAdmin={isAdmin}
                onApply={applyView}
                onSave={saveView}
                onDelete={deleteView}
              />
            )}

            <input
              className="w-full border rounded-lg p-3 mb-4"
              placeholder="Zoek op nummer, titel, omschrijving of categorie..."
              aria-label="Zoek tickets"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />

            <TicketToolbar
              user={user}
              portal={isPortal}
              clients={clients}
              lockView={page === 'mijn'}
              filters={filters}
              onFilters={setFilters}
              sort={sort}
              onSort={setSort}
              categories={categories}
              users={users}
              onExport={exportCsv}
              exportCount={visibleTickets.length}
            />

            {notice && (
              <p role="status" className="bg-green-100 text-green-800 p-3 rounded mb-4 text-sm">{notice}</p>
            )}

            {canManage && selected.size > 0 && (
              <BulkBar
                count={selected.size}
                statuses={statuses}
                users={users}
                user={user}
                busy={bulkBusy}
                onStatus={bulkStatus}
                onAssign={bulkAssign}
                onDelete={bulkDelete}
                onClear={() => setSelected(new Set())}
              />
            )}

            {canManage && !showBoard && visibleTickets.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-slate-600 mb-3 cursor-pointer w-fit">
                <input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} />
                Alles selecteren ({visibleTickets.length})
              </label>
            )}

            {showBoard ? (
              <KanbanBoard
                tickets={boardTickets}
                statuses={statuses}
                users={users}
                now={now}
                clientName={clientName}
                nameOf={nameOf}
                onOpen={setOpenTicketId}
                onMove={moveTicket}
              />
            ) : (
            <div className="space-y-4">
              {visibleTickets.map(ticket => (
                <article
                  key={ticket.id}
                  className={`ticket-card border rounded-xl p-4 ${selected.has(ticket.id) ? 'ring-2 ring-blue-500 bg-blue-50/40' : ''}`}
                >
                  <div className="flex justify-between gap-3">
                    {canManage && (
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 shrink-0"
                        aria-label={`Selecteer ticket ${ticket.id}`}
                        checked={selected.has(ticket.id)}
                        onChange={() => toggleSelected(ticket.id)}
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <span className="text-sm text-slate-500">
                        #{ticket.id}
                      </span>
                      {user && (
                        <button
                          type="button"
                          aria-label={pins.includes(ticket.id) ? `Ticket ${ticket.id} losmaken` : `Ticket ${ticket.id} vastpinnen`}
                          title={pins.includes(ticket.id) ? 'Losmaken' : 'Vastpinnen op het dashboard'}
                          onClick={() => togglePin(ticket.id)}
                          className={`ml-2 cursor-pointer ${pins.includes(ticket.id) ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'}`}
                        >{pins.includes(ticket.id) ? '★' : '☆'}</button>
                      )}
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
                      {ticket.client_id && (
                        <p className="text-sm mt-1">
                          <span className="font-semibold text-[#101D35]">{clientName(ticket.client_id) || 'Onbekende klant'}</span>
                          {ticket.contact_id && contactOf(ticket.client_id, ticket.contact_id) && (
                            <span className="text-slate-500"> · {contactOf(ticket.client_id, ticket.contact_id).name}</span>
                          )}
                        </p>
                      )}
                      <p className="ticket-desc text-slate-600 text-sm mt-2 whitespace-pre-wrap">
                        {ticket.description}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Aangemaakt {formatDate(ticket.created_at)}
                        {ticket.created_by && ` door ${nameOf(ticket.created_by)}`}
                        {ticket.updated_by && ticket.updated_at && (
                          <> · Laatst gewijzigd {formatDate(ticket.updated_at)} door {nameOf(ticket.updated_by)}</>
                        )}
                        {ticket.time_minutes > 0 && <> · <span title="Bestede tijd">⏱ {formatMinutes(ticket.time_minutes)}</span></>}
                        {ticket.checklist?.total > 0 && <> · <span title="Checklist">☑ {ticket.checklist.done}/{ticket.checklist.total}</span></>}
                        {timer?.ticket_id === ticket.id && <> · <span className="font-semibold text-green-700">⏱ timer loopt</span></>}
                        {ticket.duplicate_of && (
                          <> · <button type="button" onClick={() => setOpenTicketId(ticket.duplicate_of)} className="text-blue-700 hover:underline cursor-pointer">
                            dubbel van #{ticket.duplicate_of}
                          </button></>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0 text-right">
                      <span className="text-sm font-semibold">
                        {ticket.satisfaction && (
                          <span title={ticket.satisfaction === 'positief' ? 'Klant tevreden' : 'Klant niet tevreden'} className="mr-1">
                            {ticket.satisfaction === 'positief' ? '👍' : '👎'}
                          </span>
                        )}
                        {ticket.priority}
                      </span>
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

                  <div className="flex flex-wrap items-center gap-3 mt-4">
                    {canManage ? (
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
                    ) : (
                      <span className="rounded-full bg-slate-100 text-slate-800 px-3 py-1 text-sm font-semibold">
                        {ticket.status}
                        {ticket.assigned_to && <span className="font-normal"> · {nameOf(ticket.assigned_to)}</span>}
                      </span>
                    )}

                    {user && canManage && (
                      <select
                        className="border rounded-lg p-2"
                        aria-label={`Toegewezen aan, ticket ${ticket.id}`}
                        value={ticket.assigned_to || ''}
                        onChange={e => assignTicket(ticket.id, e.target.value)}
                      >
                        <option value="">Niet toegewezen</option>
                        {users
                          .filter(u => (u.active && u.role !== 'medewerker') || u.id === ticket.assigned_to)
                          .map(u => (
                            <option key={u.id} value={u.id}>
                              {u.full_name || u.email}{u.active ? '' : ' (geblokkeerd)'}
                            </option>
                          ))}
                      </select>
                    )}


                    {user && canManage && ticket.assigned_to !== user.id && !CLOSED_STATUSES.includes(ticket.status) && (
                      <button
                        type="button"
                        onClick={() => pickUp(ticket)}
                        className="bg-blue-600 text-white rounded-lg px-4 py-2 font-semibold cursor-pointer"
                      >
                        Pak op
                      </button>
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

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => startEditing(ticket)}
                        className="bg-[#D4DF00] text-[#101D35] rounded-lg px-4 py-2 font-semibold"
                      >
                        Bewerken
                      </button>
                    )}

                    {canManage && (
                      <button
                        onClick={() => deleteTicket(ticket.id)}
                        className="bg-red-50 text-red-700 rounded-lg px-4 py-2 cursor-pointer"
                      >
                        Verwijderen
                      </button>
                    )}
                  </div>
                </article>
              ))}

              {visibleTickets.length === 0 && (
                <p className="text-slate-500">Geen tickets gevonden.</p>
              )}
            </div>
            )}
          </section>

          )}
        </div>
      </main>

      {openTicketId && user && (
        <TicketDetail
          articles={articles}
          templates={templates}
          timer={timer}
          onTimerChanged={loadTimer}
          onOpenArticle={id => { setOpenTicketId(null); setOpenArticle(id); setPage('kennisbank') }}
          assets={assets}
          clients={clients}
          tickets={tickets}
          onOpenTicket={setOpenTicketId}
          ticketId={openTicketId}
          version={tickets.find(t => t.id === openTicketId)?.updated_at}
          user={user}
          users={users}
          onClose={() => setOpenTicketId(null)}
          onChanged={() => { loadTickets(); loadClients() }}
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
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-semibold">Klant</span>
                    <select
                      className="w-full border rounded-lg p-3 mt-1"
                      value={editClientId}
                      onChange={e => { setEditClientId(e.target.value); setEditContactId('') }}
                    >
                      <option value="">Geen klant</option>
                      {clients
                        .filter(c => c.active || String(c.id) === editClientId)
                        .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-semibold">Contactpersoon</span>
                    <select
                      className="w-full border rounded-lg p-3 mt-1"
                      value={editContactId}
                      disabled={!editClientId}
                      onChange={e => setEditContactId(e.target.value)}
                    >
                      <option value="">Geen</option>
                      {(clients.find(c => String(c.id) === editClientId)?.contacts || []).map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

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

      {paletteOpen && <CommandPalette data={searchData} onSelect={selectSearchResult} onClose={() => setPaletteOpen(false)} />}
      {helpOpen && <ShortcutHelp onClose={() => setHelpOpen(false)} />}
      <UndoToast toast={undoToast} onUndo={runUndo} onExpire={expireUndo} />

    </div>
  )
}
