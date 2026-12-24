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
import * as Icon from './icons.js'
import ProjectsPage from './ProjectsPage.jsx'
import BillingPage from './BillingPage.jsx'
import WorkloadPage, { WorkloadSummary } from './WorkloadPage.jsx'
import AuditPage from './AuditPage.jsx'
import { LabelChip } from './TicketLabels.jsx'
import KbSuggestions from './KbSuggestions.jsx'
import { swipeHandlers } from './swipe.js'
import { SkeletonLines } from './Skeleton.jsx'
import { AttentionList } from './ClientHealth.jsx'
import { loadPins, savePins, loadRecent, pushRecent } from './personal.js'
import { filterTickets, ticketsToCsv, EMPTY_FILTERS, allLabels } from './ticketFilters.js'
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
  gebruikers: 'Gebruikers',
  projecten: 'Projecten',
  facturatie: 'Facturatie',
  werkdruk: 'Werkdruk',
  auditlog: 'Auditlog'
}

// user is null op CT 101 (geen accountsysteem; daar regelt Nginx de toegang).
const PRIORITY_DOT = { Kritiek: 'bg-red-600', Hoog: 'bg-amber-500', Normaal: 'bg-blue-500', Laag: 'bg-slate-400' }
// Zelfde regel als de md-variant in index.css
const PHONE_QUERY = '(max-width: 767px), ((pointer: coarse) and (max-height: 500px))'

const NAV_GROUPS = [
  { label: 'Werk', ids: ['dashboard', 'tickets', 'mijn', 'bord', 'projecten', 'nieuw'] },
  { label: 'Klanten', ids: ['klanten', 'agenda', 'inventaris', 'verloopt'] },
  { label: 'Overzicht', ids: ['werkdruk', 'uren', 'facturatie', 'kennisbank', 'terugkerend', 'statistieken'] },
  { label: 'Beheer', ids: ['instellingen', 'gebruikers', 'auditlog'] }
]
const NAV_ICONS = {
  dashboard: Icon.LayoutDashboard, tickets: Icon.Inbox, mijn: Icon.UserRound, bord: Icon.Columns3, projecten: Icon.FolderKanban, nieuw: Icon.PlusCircle,
  klanten: Icon.Building2, agenda: Icon.CalendarDays, inventaris: Icon.Monitor, verloopt: Icon.CalendarClock,
  werkdruk: Icon.Gauge, uren: Icon.Clock, facturatie: Icon.Receipt, kennisbank: Icon.BookOpen, terugkerend: Icon.Repeat, statistieken: Icon.BarChart3,
  instellingen: Icon.Settings, gebruikers: Icon.Users, auditlog: Icon.History
}
const initials = name => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('')

export default function App({ user = null, onSignOut }) {
  const isAdmin = user?.role === 'beheerder'
  // Medewerkers (meldportaal) mogen tickets alleen indienen, lezen en erop reageren.
  const canManage = !user || user.role !== 'medewerker'
  const isPortal = user?.role === 'medewerker'
  const [users, setUsers] = useState([])
  const [openTicketId, setOpenTicketIdRaw] = useState(null)
  // Elke keer openen krijgt een nummer, zodat een sluit-animatie van eerder een opnieuw geopend ticket niet sluit.
  const [openSeq, setOpenSeq] = useState(0)
  const openSeqRef = useRef(0)
  const setOpenTicketId = useCallback(id => { openSeqRef.current += 1; setOpenSeq(openSeqRef.current); setOpenTicketIdRaw(id) }, [])
  const [categories, setCategories] = useState([])
  const [clients, setClients] = useState([])
  const [assets, setAssets] = useState([])
  const [assetClient, setAssetClient] = useState('')
  const [openClient, setOpenClient] = useState(null)
  const [openProjectId, setOpenProjectId] = useState(null)
  const [projects, setProjects] = useState([])
  const [health, setHealth] = useState([])
  const [expiring, setExpiring] = useState([])
  const [templates, setTemplates] = useState([])
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [statusSheet, setStatusSheet] = useState(null)
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(PHONE_QUERY).matches)

  // Telefoon of desktop bijhouden (voor het uitschuifmenu).
  useEffect(() => {
    const mq = window.matchMedia?.(PHONE_QUERY)
    if (!mq) return
    const update = () => { setIsMobile(mq.matches); if (!mq.matches) setMenuOpen(false) }
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  // Open menu op telefoon: pagina eronder niet laten scrollen, Escape sluit.
  useEffect(() => {
    if (!menuOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = e => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey) }
  }, [menuOpen])
  const [pins, setPins] = useState([])
  const [savedViews, setSavedViews] = useState([])
  const [timer, setTimer] = useState(null)
  const [inbox, setInbox] = useState({ items: [], unread: 0 })
  const lastNotified = useRef(null)
  const [recent, setRecent] = useState([])
  const [undoToast, setUndoToast] = useState(null)
  const [pendingDeletes, setPendingDeletes] = useState(() => new Set())
  // Animaties: tickets die net veranderd zijn lichten kort op; verwijderde klappen eerst dicht.
  const [flash, setFlash] = useState(() => new Set())
  const [leaving, setLeaving] = useState(() => new Set())
  const seenRef = useRef(null)
  const [ticketsLoaded, setTicketsLoaded] = useState(false)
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
      // Nieuw of gewijzigd sinds de vorige keer (niet bij de eerste keer laden): kort laten oplichten
      const seen = seenRef.current
      const stamp = t => `${t.updated_at || ''}|${t.status}|${t.assigned_to || ''}`
      if (seen) {
        const changed = data.filter(t => seen.get(t.id) !== stamp(t)).map(t => t.id)
        if (changed.length && changed.length < 20) {
          setFlash(new Set(changed))
          setTimeout(() => setFlash(new Set()), 1200)
        }
      }
      seenRef.current = new Map(data.map(t => [t.id, stamp(t)]))
      setTickets(data)
      setTicketsLoaded(true)
      setSelected(prev => {
        const ids = new Set(data.map(t => t.id))
        const next = new Set([...prev].filter(id => ids.has(id)))
        return next.size === prev.size ? prev : next
      })
      setError('')
    } catch {
      setError('Kan tickets niet ophalen.')
      setTicketsLoaded(true)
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
    loadProjects()
    loadHealth()
  }

  // Signalen verversen als je het dashboard of de klanten opent.
  useEffect(() => {
    if (user && user.role !== 'medewerker' && (page === 'dashboard' || page === 'klanten')) loadHealth()
  }, [page, user])

  async function loadHealth() {
    try {
      const response = await apiFetch('/api/clients/health')
      if (response.ok) {
        const data = await response.json()
        if (Array.isArray(data)) setHealth(data)
      }
    } catch { /* geen signalen */ }
  }

  // Projectnamen voor de ticketlijst en het ticket; mislukt stil als SQL 26 nog ontbreekt.
  async function loadProjects() {
    try {
      const response = await apiFetch('/api/projects')
      if (response.ok) setProjects((await response.json()).map(p => ({ id: p.id, name: p.name, status: p.status })))
    } catch { /* geen projecten */ }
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
      const articleMatch = /^#artikel-(\d+)$/.exec(window.location.hash)
      if (!match && !articleMatch && !(pageMatch && pageTitles[pageMatch[1]])) return
      if (match) setOpenTicketId(Number(match[1]))
      else if (articleMatch) { setOpenArticle(Number(articleMatch[1])); setPage('kennisbank') }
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
      if (user) setPage('tickets')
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
    // Eerst dichtklappen, daarna pas uit de lijst
    setLeaving(current => new Set([...current, ...ids]))
    setTimeout(() => {
      setLeaving(current => new Set([...current].filter(x => !ids.includes(x))))
      setPendingDeletes(current => new Set([...current, ...ids]))
    }, 220)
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
    ...(user ? [['mijn', isPortal ? 'Mijn meldingen' : 'Mijn tickets'], ['bord', 'Bord'], ['projecten', 'Projecten'], ['klanten', 'Klanten'], ['agenda', 'Agenda'], ['inventaris', 'Inventaris'], ['verloopt', 'Verloopt'], ['uren', 'Uren'], ['kennisbank', 'Kennisbank'], ['terugkerend', 'Terugkerend']] : []),
    ['nieuw', isPortal ? 'Nieuwe melding' : 'Nieuw ticket'],
    ...(user && user.role !== 'medewerker' ? [['werkdruk', 'Werkdruk'], ['facturatie', 'Facturatie'], ['statistieken', 'Statistieken']] : []),
    ['instellingen', 'Instellingen'],
    ...(isAdmin ? [['gebruikers', 'Gebruikers']] : []),
    ...(user && user.role !== 'medewerker' ? [['auditlog', 'Auditlog']] : [])
  ]

  const labelList = allLabels(tickets)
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

      {/* Telefoon: donkere achtergrond achter het uitgeschoven menu */}
      {menuOpen && <div className="md:hidden fixed inset-0 z-30 bg-slate-900/50" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

      {/* Zijbalk: vast op desktop, uitschuifmenu op telefoon */}
      <aside
        id="hoofdmenu-paneel"
        inert={isMobile && !menuOpen ? true : undefined}
        aria-label="Menu"
        className={`app-sidebar bg-[#101D35] text-slate-200 fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] md:w-56 md:z-20
                    flex flex-col overflow-y-auto overscroll-contain px-3 pb-4 transition-transform duration-200
                    ${menuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'} md:translate-x-0 md:shadow-none`}
      >
        <div className="flex items-center justify-between gap-2 px-1 mb-5">
          <div className="logo-box bg-white rounded-md px-3 py-2">
            <img src="/ictmyday-logo.png" alt="ICTmyday" className="h-7 w-auto" />
          </div>
          <button type="button" onClick={() => setMenuOpen(false)} aria-label="Menu sluiten"
            className="md:hidden flex items-center justify-center w-11 h-11 rounded-md text-slate-300 hover:bg-white/10 cursor-pointer">
            <Icon.X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav id="hoofdmenu" aria-label="Hoofdmenu" className="flex flex-col gap-4">
          {NAV_GROUPS.map(group => {
            const items = navItems.filter(([id]) => group.ids.includes(id))
            if (!items.length) return null
            return (
              <div key={group.label}>
                <p className="px-3 mb-1 text-[11px] text-slate-400">{group.label}</p>
                <div className="flex flex-col">
                  {items.map(([id, label]) => {
                    const NavIcon = NAV_ICONS[id] || Icon.CircleDot
                    const active = page === id
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => { setPage(id); setMenuOpen(false) }}
                        className={`relative flex items-center gap-3 md:gap-2.5 text-left rounded-md px-3 py-3 md:py-1.5 text-[15px] md:text-[13px] ${
                          active ? 'bg-white/10 text-white font-medium' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[#D4DF00]" aria-hidden="true" />}
                        <NavIcon size={18} strokeWidth={1.75} className="shrink-0 md:w-4 md:h-4" aria-hidden="true" />
                        <span className="flex-1">{label}</span>
                        {id === 'mijn' && myOpenCount > 0 && (
                          <span className="text-[11px] font-semibold rounded bg-[#D4DF00] text-[#101D35] px-1.5 leading-5">{myOpenCount}</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        {user && (
          <div className="md:hidden mt-6 pt-4 border-t border-white/10 flex flex-col gap-1">
            <div className="flex items-center gap-3 px-3 py-2">
              <span className="h-9 w-9 rounded-full bg-white/15 text-white text-sm font-semibold flex items-center justify-center shrink-0" aria-hidden="true">
                {initials(user.full_name || user.email)}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-white font-medium truncate">{user.full_name || user.email}</span>
                <span className="block text-xs text-slate-400">{ROLE_LABELS[user.role]}</span>
              </span>
            </div>
            <button type="button" onClick={() => updateSettings({ theme: isDark(settings.theme) ? 'licht' : 'donker' })}
              className="flex items-center gap-2.5 rounded-md px-3 py-3 text-left text-slate-300 hover:bg-white/5 cursor-pointer">
              {isDark(settings.theme) ? <Icon.Sun size={18} aria-hidden="true" /> : <Icon.Moon size={18} aria-hidden="true" />}
              {isDark(settings.theme) ? 'Lichte modus' : 'Donkere modus'}
            </button>
            <button type="button" onClick={onSignOut} className="flex items-center gap-2.5 rounded-md px-3 py-3 text-left text-slate-300 hover:bg-white/5 cursor-pointer">
              <Icon.LogOut size={18} aria-hidden="true" /> Uitloggen
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 mt-auto pt-6 px-3 text-[11px] text-slate-400">
          <span className="h-1.5 w-1.5 rounded-full bg-[#D4DF00]" aria-hidden="true" />
          Testomgeving
        </div>
      </aside>

      <header className="app-header bg-white border-b border-[var(--line)] md:ml-56 sticky top-0 z-10">
        <div className="flex items-center justify-between gap-2 md:gap-3 px-3 md:px-6 h-14">
          <button
            type="button"
            aria-label="Menu"
            aria-expanded={menuOpen}
            aria-controls="hoofdmenu-paneel"
            onClick={() => setMenuOpen(true)}
            className="md:hidden flex items-center justify-center w-11 h-11 -ml-1 rounded-md text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Icon.MenuIcon size={22} aria-hidden="true" />
          </button>
          <span className="md:hidden flex-1 min-w-0 truncate font-semibold text-[15px]">{pageTitles[page]}</span>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="Overal zoeken (Ctrl+K)"
            aria-label="Zoeken"
            className="flex items-center justify-center md:justify-start gap-2 rounded-md md:border border-[var(--line)] md:bg-slate-50 hover:bg-slate-100 w-11 h-11 md:w-80 md:h-9 md:px-3 shrink-0 text-sm text-slate-600 md:text-slate-500 cursor-pointer"
          >
            <Icon.Search size={18} aria-hidden="true" className="md:w-[15px] md:h-[15px]" />
            <span className="hidden md:inline">Zoeken</span>
            <kbd className="hidden md:inline ml-auto rounded border border-[var(--line)] bg-white px-1.5 text-[11px] text-slate-500">Ctrl K</kbd>
          </button>

          <div className="flex items-center gap-0 md:gap-2 shrink-0">
            {user && (
              <span
                className={`hidden lg:flex items-center gap-1.5 text-xs mr-2 ${live ? 'text-green-700' : 'text-slate-500'}`}
                title={live ? 'Wijzigingen van collega\'s verschijnen direct' : 'Niet live verbonden; de lijst ververst automatisch volgens je instellingen'}
              >
                <span className={`h-2 w-2 rounded-full ${live ? 'bg-green-500' : 'bg-slate-400'}`} aria-hidden="true" />
                {live ? 'Live' : 'Niet live'}
              </span>
            )}

            {user && <InboxBell items={inbox.items} unread={inbox.unread} onOpen={openNotification} onReadAll={readAllNotifications} />}

            <button
              type="button"
              aria-label={isDark(settings.theme) ? 'Lichte modus' : 'Donkere modus'}
              title={isDark(settings.theme) ? 'Lichte modus' : 'Donkere modus'}
              onClick={() => updateSettings({ theme: isDark(settings.theme) ? 'licht' : 'donker' })}
              className="hidden md:flex rounded-md w-9 h-9 items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              {isDark(settings.theme) ? <Icon.Sun size={17} aria-hidden="true" /> : <Icon.Moon size={17} aria-hidden="true" />}
            </button>

            {user && (
              <div className="hidden sm:flex items-center gap-2 pl-2 ml-1 border-l border-[var(--line)]">
                <span className="h-7 w-7 rounded-full bg-blue-600 text-white text-[11px] font-semibold flex items-center justify-center" aria-hidden="true">
                  {initials(user.full_name || user.email)}
                </span>
                <span className="leading-tight">
                  <span className="block text-[13px] font-medium">{user.full_name || user.email}</span>
                  <span className="block text-[11px] text-slate-500">{ROLE_LABELS[user.role]}</span>
                </span>
              </div>
            )}

            {user && (
              <button
                type="button"
                onClick={onSignOut}
                title="Uitloggen"
                className="hidden md:flex items-center gap-1.5 rounded-md px-2 h-9 text-[13px] text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Icon.LogOut size={16} aria-hidden="true" />
                Uitloggen
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="app-main p-3 sm:p-4 md:p-6 md:ml-56 max-w-[1600px] min-w-0">

        <h2 id="dashboard" className="hidden md:block text-xl font-semibold mb-4">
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
        <div role="group" aria-label="Tickets per status" className="grid grid-cols-2 sm:grid-cols-4 lg:flex mb-5 bg-white border rounded-lg overflow-hidden divide-x divide-y lg:divide-y-0">
          {['Alle', ...statuses, ...(user ? ['Te laat'] : [])].map(status => {
            const count = status === 'Alle'
              ? tickets.length
              : status === 'Te laat'
                ? tickets.filter(t => isOverdue(t, now)).length
                : tickets.filter(t => t.status === status).length
            const alarm = status === 'Te laat' && count > 0
            return (
              <button
                key={status}
                aria-pressed={filter === status}
                onClick={() => setFilter(status)}
                className={`relative flex-1 text-left px-4 py-3 cursor-pointer ${filter === status ? 'bg-slate-50' : 'hover:bg-slate-50'}`}
              >
                {filter === status && <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-blue-600" aria-hidden="true" />}
                <span className={`block text-xl font-semibold leading-tight ${alarm ? 'text-red-700' : ''}`}>{count}</span>
                <span className={`block text-xs mt-0.5 ${alarm ? 'text-red-700' : 'text-slate-500'}`}> {status}</span>
              </button>
            )
          })}
        </div>

        )}

        {page === 'dashboard' && user && user.role !== 'medewerker' && (
          <AttentionList clients={clients} health={health} onOpen={id => { setOpenClient({ id, n: Date.now() }); setPage('klanten') }} />
        )}

        {page === 'dashboard' && user && user.role !== 'medewerker' && <WorkloadSummary onOpen={() => setPage('werkdruk')} />}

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
            health={health}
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

        {page === 'facturatie' && user && user.role !== 'medewerker' && <BillingPage user={user} />}
        {page === 'auditlog' && user && user.role !== 'medewerker' && <AuditPage users={users} clients={clients} nameOf={nameOf} />}
        {page === 'werkdruk' && user && user.role !== 'medewerker' && <WorkloadPage user={user} users={users} nameOf={nameOf} />}

        {page === 'projecten' && user && (
          <ProjectsPage
            users={users}
            clients={clients}
            tickets={tickets}
            nameOf={nameOf}
            openId={openProjectId}
            onOpen={setOpenProjectId}
            onOpenTicket={setOpenTicketId}
            onTicketsChanged={() => { loadTickets(); loadProjects() }}
          />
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

          {page === 'nieuw' && (
          <section id="nieuw-ticket" className="bg-white rounded-xl shadow p-5 lg:col-span-2 max-w-2xl">
            <h3 className="text-base font-semibold mb-5">Nieuw ticket</h3>

            <form onSubmit={createTicket} className="space-y-4">
              {user && templates.some(t => t.type === 'ticket') && (
                <select className="w-full border rounded-md px-3 py-2 bg-slate-50" aria-label="Sjabloon" value={templateId} onChange={e => applyTemplate(e.target.value)}>
                  <option value="">Sjabloon gebruiken (optioneel)...</option>
                  {templates.filter(t => t.type === 'ticket').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              )}
              <input
                className="w-full border rounded-md px-3 py-2"
                placeholder="Titel"
                aria-label="Titel"
                value={title}
                onChange={e => setTitle(e.target.value)}
                required
              />

              <textarea
                className="w-full border rounded-md px-3 py-2"
                placeholder="Omschrijving"
                aria-label="Omschrijving"
                rows="4"
                value={description}
                onChange={e => setDescription(e.target.value)}
              />

              <KbSuggestions articles={articles} title={title} description={description} category={category}
                onOpen={id => window.open(`${window.location.pathname}#artikel-${id}`, '_blank', 'noopener')} />

              <select
                className="w-full border rounded-md px-3 py-2"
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
                  className="w-full border rounded-md px-3 py-2"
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
                  className="w-full border rounded-md px-3 py-2"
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
                <div className="border rounded-md px-3 py-2 text-sm bg-slate-50">
                  <div className="flex justify-between gap-2">
                    <b>Checklist ({checklistDraft.length} stappen)</b>
                    <button type="button" onClick={() => setChecklistDraft([])} className="text-slate-500 underline cursor-pointer">Weghalen</button>
                  </div>
                  <ul className="list-disc ml-5 mt-1 text-slate-700">{checklistDraft.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>
              )}

              {user && categories.length > 0 && (
                <select
                  className="w-full border rounded-md px-3 py-2"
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

              <button className="w-full bg-blue-600 text-white rounded-lg p-2.5 font-semibold cursor-pointer">
                Ticket aanmaken
              </button>
            </form>
          </section>

          )}

          {['dashboard', 'tickets', 'mijn', 'bord'].includes(page) && (
          <section id="tickets" className="lg:col-span-3 bg-white rounded-xl shadow p-5">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h3 className="text-base font-semibold">
                Tickets ({showBoard ? boardTickets.length : visibleTickets.length})
              </h3>
              {user && ['tickets', 'mijn'].includes(page) && (
                <div className="flex rounded-lg border overflow-hidden text-sm" role="group" aria-label="Weergave lijst of bord">
                  {[['lijst', 'Lijst'], ['bord', 'Bord']].map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={settings.ticketView === id} onClick={() => updateSettings({ ticketView: id })}
                      className={`px-3 py-1.5 cursor-pointer ${settings.ticketView === id ? 'bg-blue-600 text-white' : ''}`}>{label}</button>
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
              className="w-full border rounded-md px-3 py-2 mb-4"
              placeholder="Zoek op nummer, titel, omschrijving, categorie of label..."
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
              labels={labelList}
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
            <div className="md:overflow-x-auto">
              <table className="data-table ticket-table w-full text-[13px] md:min-w-[860px]">
                <thead>
                  <tr>
                    {canManage && <th className="w-8"><span className="sr-only">Selecteren</span></th>}
                    <th className="w-16">#</th>
                    <th>Ticket</th>
                    <th className="w-36">Status</th>
                    <th className="w-24">Prioriteit</th>
                    {user && <th className="w-40">Toegewezen</th>}
                    <th className="w-40">Deadline</th>
                    <th className="w-28 hidden xl:table-cell">Gewijzigd</th>
                    <th className="w-px"><span className="sr-only">Acties</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTickets.map(ticket => {
                    const badge = slaBadge(ticket, now)
                    const sub = [
                      ticket.client_id && (clientName(ticket.client_id) || 'Onbekende klant'),
                      ticket.contact_id && contactOf(ticket.client_id, ticket.contact_id)?.name,
                      ticket.category,
                      ticket.project_id && projects.find(p => p.id === ticket.project_id)?.name
                    ].filter(Boolean)
                    return (
                      <tr
                        key={ticket.id}
                        data-ticket-row
                        data-mine={ticket.assigned_to && ticket.assigned_to === user?.id ? '' : undefined}
                        data-flash={flash.has(ticket.id) ? '' : undefined}
                        data-leaving={leaving.has(ticket.id) ? '' : undefined}
                        {...swipeHandlers({
                          enabled: isMobile && canManage,
                          onLeft: ticket.assigned_to !== user?.id && !CLOSED_STATUSES.includes(ticket.status) ? () => pickUp(ticket) : null,
                          onRight: () => setStatusSheet(ticket)
                        })}
                        className={`ticket-row ${selected.has(ticket.id) ? 'bg-blue-50' : ''} ${ticket.assigned_to && ticket.assigned_to === user?.id ? 'shadow-[inset_3px_0_0_#D4DF00]' : ''}`}
                      >
                        {canManage && (
                          <td className="c-sel">
                            <input
                              type="checkbox"
                              className="h-4 w-4 align-middle"
                              aria-label={`Selecteer ticket ${ticket.id}`}
                              checked={selected.has(ticket.id)}
                              onChange={() => toggleSelected(ticket.id)}
                            />
                          </td>
                        )}
                        <td className="c-id whitespace-nowrap text-slate-500">
                          {ticket.id}
                          {user && (
                            <button
                              type="button"
                              aria-label={pins.includes(ticket.id) ? `Ticket ${ticket.id} losmaken` : `Ticket ${ticket.id} vastpinnen`}
                              title={pins.includes(ticket.id) ? 'Losmaken' : 'Vastpinnen op het dashboard'}
                              onClick={() => togglePin(ticket.id)}
                              className={`inline-tap ml-0.5 p-1.5 -my-1.5 align-[-2px] cursor-pointer ${pins.includes(ticket.id) ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500'}`}
                            >
                              <Icon.Star size={15} fill={pins.includes(ticket.id) ? 'currentColor' : 'none'} aria-hidden="true" />
                            </button>
                          )}
                        </td>
                        <td className="c-main min-w-52">
                          {user ? (
                            <button type="button" onClick={() => setOpenTicketId(ticket.id)} className="ticket-title text-left font-medium hover:underline cursor-pointer">
                              {ticket.title}
                            </button>
                          ) : (
                            <span className="ticket-title font-medium">{ticket.title}</span>
                          )}
                          <div className="ticket-sub flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                            {sub.length > 0 && <span>{sub.join(', ')}</span>}
                            {ticket.created_by && <span>door {nameOf(ticket.created_by)}</span>}
                            {(ticket.labels || []).map(l => <LabelChip key={l} label={l} />)}
                            {ticket.satisfaction && (
                              <span title={ticket.satisfaction === 'positief' ? 'Klant tevreden' : 'Klant niet tevreden'} className={ticket.satisfaction === 'positief' ? 'text-green-700' : 'text-red-700'}>
                                {ticket.satisfaction === 'positief' ? <Icon.ThumbsUp size={12} aria-label="Klant tevreden" /> : <Icon.ThumbsDown size={12} aria-label="Klant niet tevreden" />}
                              </span>
                            )}
                            {ticket.time_minutes > 0 && <span title="Bestede tijd" className="inline-flex items-center gap-1"><Icon.Clock size={12} aria-hidden="true" />{formatMinutes(ticket.time_minutes)}</span>}
                            {ticket.checklist?.total > 0 && <span title="Checklist" className="inline-flex items-center gap-1"><Icon.CheckSquare size={12} aria-hidden="true" />{ticket.checklist.done}/{ticket.checklist.total}</span>}
                            {timer?.ticket_id === ticket.id && <span className="inline-flex items-center gap-1 font-medium text-green-700"><Icon.Timer size={12} aria-hidden="true" />Timer loopt</span>}
                            {ticket.duplicate_of && (
                              <button type="button" onClick={() => setOpenTicketId(ticket.duplicate_of)} className="text-blue-700 hover:underline cursor-pointer">
                                dubbel van #{ticket.duplicate_of}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="c-status">
                          {canManage ? (
                            <select
                              className="w-full border rounded-md px-1.5 py-1 bg-transparent"
                              aria-label={`Status ticket ${ticket.id}`}
                              value={ticket.status}
                              onChange={e => changeStatus(ticket.id, e.target.value)}
                            >
                              {statuses.map(status => <option key={status}>{status}</option>)}
                            </select>
                          ) : (
                            <span className="rounded bg-slate-100 text-slate-800 px-2 py-0.5">{ticket.status}</span>
                          )}
                        </td>
                        <td className="c-prio whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`h-2 w-2 rounded-full ${PRIORITY_DOT[ticket.priority] || 'bg-slate-400'}`} aria-hidden="true" />
                            {ticket.priority}
                          </span>
                        </td>
                        {user && (
                          <td className="c-assign">
                            {canManage ? (
                              <select
                                className="w-full border rounded-md px-1.5 py-1 bg-transparent"
                                aria-label={`Toegewezen aan, ticket ${ticket.id}`}
                                value={ticket.assigned_to || ''}
                                onChange={e => assignTicket(ticket.id, e.target.value)}
                              >
                                <option value="">Niet toegewezen</option>
                                {users
                                  .filter(u => (u.active && u.role !== 'medewerker') || u.id === ticket.assigned_to)
                                  .map(u => (
                                    <option key={u.id} value={u.id}>{u.full_name || u.email}{u.active ? '' : ' (geblokkeerd)'}</option>
                                  ))}
                              </select>
                            ) : (ticket.assigned_to ? nameOf(ticket.assigned_to) : '–')}
                          </td>
                        )}
                        <td className="c-due whitespace-nowrap">
                          {badge
                            ? <span title={badge.title} className={`text-xs font-medium rounded px-1.5 py-0.5 ${badge.tone}`}>
                                {badge.text.startsWith('Deadline ') ? <><span className="md:hidden">Deadline </span>{badge.text.slice(9)}</> : badge.text}
                              </span>
                            : <span className="text-slate-400">–</span>}
                        </td>
                        <td className="c-upd whitespace-nowrap text-xs text-slate-500 hidden xl:table-cell" title={`Aangemaakt ${formatDate(ticket.created_at)}${ticket.created_by ? ` door ${nameOf(ticket.created_by)}` : ''}`}>
                          {formatDate(ticket.updated_at || ticket.created_at)}
                          {ticket.updated_by && <span className="block">{nameOf(ticket.updated_by)}</span>}
                        </td>
                        <td className="c-act whitespace-nowrap text-right">
                          <span className="inline-flex items-center gap-0.5">
                            {user && canManage && ticket.assigned_to !== user.id && !CLOSED_STATUSES.includes(ticket.status) && (
                              <button type="button" onClick={() => pickUp(ticket)} className="whitespace-nowrap inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium hover:bg-slate-100 cursor-pointer">
                                <Icon.Hand size={14} aria-hidden="true" />Pak op
                              </button>
                            )}
                            {user && (
                              <button type="button" aria-label="Details & reacties" title="Details en reacties" onClick={() => setOpenTicketId(ticket.id)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer">
                                <Icon.ExternalLink size={15} aria-hidden="true" />
                              </button>
                            )}
                            {canManage && (
                              <button type="button" aria-label="Bewerken" title="Bewerken" onClick={() => startEditing(ticket)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer">
                                <Icon.Pencil size={15} aria-hidden="true" />
                              </button>
                            )}
                            {canManage && (
                              <button type="button" aria-label="Verwijderen" title="Verwijderen" onClick={() => deleteTicket(ticket.id)} className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer">
                                <Icon.Trash2 size={15} aria-hidden="true" />
                              </button>
                            )}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {visibleTickets.length === 0 && !ticketsLoaded && <SkeletonLines rows={4} label="Tickets laden" />}
              {visibleTickets.length === 0 && ticketsLoaded && (
                <p className="text-slate-500 py-8 text-center">Geen tickets gevonden. Pas de filters aan of maak een nieuw ticket.</p>
              )}
            </div>
            )}
          </section>

          )}
        </div>
      </main>

      {/* Telefoon: status kiezen na naar rechts vegen */}
      {statusSheet && (
        <div className="fixed inset-0 z-[60] flex items-end bg-slate-900/40" onClick={() => setStatusSheet(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Status ticket ${statusSheet.id}`} onClick={e => e.stopPropagation()}
            className="status-sheet w-full bg-white rounded-t-2xl shadow-2xl px-4 pt-3">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300" aria-hidden="true" />
            <p className="text-xs text-slate-500">Ticket #{statusSheet.id}</p>
            <p className="font-semibold mb-3 truncate">{statusSheet.title}</p>
            <div className="grid gap-2">
              {statuses.filter(st => st !== statusSheet.status).map(st => (
                <button key={st} type="button" onClick={() => { changeStatus(statusSheet.id, st); setStatusSheet(null) }}
                  className="w-full text-left rounded-lg border px-4 py-3 font-medium cursor-pointer active:bg-slate-100">
                  {st}
                </button>
              ))}
              <button type="button" onClick={() => setStatusSheet(null)} className="w-full rounded-lg px-4 py-3 text-slate-600 cursor-pointer">Annuleren</button>
            </div>
          </div>
        </div>
      )}

      {/* Telefoon: vaste balk onderin en een knop voor een nieuw ticket */}
      {user && !isPortal && (
        <>
          {page !== 'nieuw' && !openTicketId && (
            <button type="button" onClick={() => { setPage('nieuw'); window.scrollTo(0, 0) }} aria-label="Nieuw ticket maken"
              className="app-fab md:hidden fixed right-4 z-30 w-14 h-14 rounded-full bg-[#101D35] text-white shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition-transform">
              <Icon.Plus size={26} aria-hidden="true" />
            </button>
          )}
          <nav aria-label="Snelmenu" className="app-tabbar md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[var(--line)] grid grid-cols-5">
            {['dashboard', 'tickets', 'mijn', 'agenda'].includes(page) && (
              <span className="tab-indicator absolute top-0 h-[3px] rounded-b bg-[#D4DF00]" aria-hidden="true"
                style={{ width: 'calc(20% - 2rem)', left: `calc(${['dashboard', 'tickets', 'mijn', 'agenda'].indexOf(page) * 20}% + 1rem)` }} />
            )}
            {[['dashboard', 'Start', Icon.LayoutDashboard], ['tickets', 'Tickets', Icon.Inbox], ['mijn', 'Mijn', Icon.UserRound], ['agenda', 'Agenda', Icon.CalendarDays]].map(([id, label, tabIcon]) => { const TabIcon = tabIcon; return (
              <button key={id} type="button" aria-current={page === id ? 'page' : undefined}
                onClick={() => { setPage(id); setMenuOpen(false); window.scrollTo(0, 0) }}
                className={`relative flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] cursor-pointer ${page === id ? 'text-[#101D35] font-semibold' : 'text-slate-500'}`}>
                <span className="relative">
                  <TabIcon size={21} strokeWidth={page === id ? 2.2 : 1.75} aria-hidden="true" />
                  {id === 'mijn' && myOpenCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-[#D4DF00] text-[#101D35] text-[10px] font-bold leading-4 text-center">{myOpenCount}</span>
                  )}
                </span>
                {label}
              </button>
            ) })}
            <button type="button" aria-label="Menu openen" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] text-slate-500 cursor-pointer">
              <Icon.MenuIcon size={21} strokeWidth={1.75} aria-hidden="true" />
              Menu
            </button>
          </nav>
        </>
      )}

      {openTicketId && user && (
        <TicketDetail
          key={openSeq}
          articles={articles}
          templates={templates}
          timer={timer}
          onTimerChanged={loadTimer}
          onOpenArticle={id => { setOpenTicketId(null); setOpenArticle(id); setPage('kennisbank') }}
          assets={assets}
          clients={clients}
          tickets={tickets}
          onOpenTicket={setOpenTicketId}
          onOpenClient={id => { setOpenTicketId(null); setOpenClient({ id, n: Date.now() }); setPage('klanten') }}
          projects={projects}
          allLabels={labelList}
          onOpenProject={id => { setOpenTicketId(null); setOpenProjectId(id); setPage('projecten') }}
          ticketId={openTicketId}
          version={tickets.find(t => t.id === openTicketId)?.updated_at}
          user={user}
          users={users}
          openSeq={openSeq}
          onClose={(id, seq) => { if (seq === undefined || seq === openSeqRef.current) setOpenTicketIdRaw(current => (id === undefined || current === id ? null : current)) }}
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
                  className="w-full border rounded-md px-3 py-2 mt-1"
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  maxLength={200}
                  required
                />
              </label>

              <label className="block">
                <span className="font-semibold">Omschrijving</span>
                <textarea
                  className="w-full border rounded-md px-3 py-2 mt-1"
                  rows={5}
                  maxLength={5000}
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value)}
                />
              </label>

              <label className="block">
                <span className="font-semibold">Prioriteit</span>
                <select
                  className="w-full border rounded-md px-3 py-2 mt-1"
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
                      className="w-full border rounded-md px-3 py-2 mt-1"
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
                      className="w-full border rounded-md px-3 py-2 mt-1"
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
                    className="w-full border rounded-md px-3 py-2 mt-1"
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
                  className="flex-1 border rounded-md px-3 py-2"
                >
                  Annuleren
                </button>

                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 bg-[#D4DF00] text-[#101D35] font-bold rounded-md px-3 py-2 disabled:opacity-50"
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
