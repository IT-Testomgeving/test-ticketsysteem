import { getSupabase } from './supabase.js'
import { CLOSED_STATUSES, PAUSE_STATUS, makeIsOffDay } from './sla.js'
import { loadIsOffDay } from './daysoff.js'
import { dateNL } from './contracts.js'
import { expiringItems } from './expiry.js'
import { logJob } from './recurring.js'

// Berichten naar een Teams-kanaal via een Workflows-webhook ("Post to a channel when a
// webhook request is received"). De URL staat in TEAMS_WEBHOOK_URL (zelf instellen in Vercel).

export const WARN_MINUTES = 60
const SITE = () => (process.env.SITE_URL || '').replace(/\/+$/, '')

export function teamsConfigured() {
  const url = process.env.TEAMS_WEBHOOK_URL || ''
  return /^https:\/\/\S+$/.test(url)
}

// Adaptive Card met titel, optionele tekst, feiten en knop.
export function card({ title, text, facts = [], sections = [], url, urlLabel = 'Openen in ticketsysteem', tone = 'default' }) {
  const color = { kritiek: 'Attention', waarschuwing: 'Warning', goed: 'Good', default: 'Accent' }[tone] || 'Accent'
  const body = [{ type: 'TextBlock', text: title, weight: 'Bolder', size: 'Medium', color, wrap: true }]
  if (text) body.push({ type: 'TextBlock', text, wrap: true })
  if (facts.length) body.push({ type: 'FactSet', facts: facts.filter(f => f.value).map(f => ({ title: f.title, value: String(f.value) })) })
  for (const s of sections) {
    body.push({ type: 'TextBlock', text: s.title, weight: 'Bolder', spacing: 'Medium', wrap: true })
    body.push({ type: 'TextBlock', text: s.lines.length ? s.lines.map(l => `- ${l}`).join('\n') : '_Niets_', wrap: true, spacing: 'Small' })
  }
  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.4',
        body,
        ...(url ? { actions: [{ type: 'Action.OpenUrl', title: urlLabel, url }] } : {})
      }
    }]
  }
}

export async function postToTeams(message) {
  if (!teamsConfigured()) return { sent: false, reason: 'niet ingesteld' }
  const response = await fetch(process.env.TEAMS_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(10000)
  })
  if (!response.ok) throw new Error(`Teams antwoordde met ${response.status}`)
  return { sent: true }
}

// Versturen zonder dat een mislukking de eigenlijke actie laat mislukken.
export async function sendSafe(message, what) {
  try {
    return await postToTeams(message)
  } catch (err) {
    console.error(`Teams-bericht (${what}) mislukt:`, err.message)
    await logJob('teams', 'fout', `${what}: ${err.message}`)
    return { sent: false, reason: err.message }
  }
}

const ticketUrl = (site, id) => `${site || SITE()}/#ticket-${id}`

async function clientName(id) {
  if (!id) return null
  const { data } = await getSupabase().from('clients').select('name').eq('id', id).maybeSingle()
  return data?.name || null
}

async function personName(id) {
  if (!id) return null
  const { data } = await getSupabase().from('profiles').select('full_name, email').eq('id', id).maybeSingle()
  return data ? data.full_name || data.email : null
}

const nlTime = iso => new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

// Nieuw ticket met prioriteit Kritiek (of verhoogd naar Kritiek).
export async function teamsCritical(ticket, { site, actorName, raised = false } = {}) {
  if (!teamsConfigured()) return { sent: false }
  return sendSafe(card({
    title: `🚨 ${raised ? 'Prioriteit verhoogd naar Kritiek' : 'Nieuw kritiek ticket'}: #${ticket.id} ${ticket.title}`,
    tone: 'kritiek',
    facts: [
      { title: 'Klant', value: await clientName(ticket.client_id) },
      { title: 'Deadline', value: ticket.due_at ? nlTime(ticket.due_at) : null },
      { title: 'Toegewezen aan', value: (await personName(ticket.assigned_to)) || 'Niemand' },
      { title: 'Door', value: actorName }
    ],
    url: ticketUrl(site, ticket.id)
  }), 'kritiek ticket')
}

// Strippenkaart gaat onder nul.
export async function teamsBundleEmpty({ clientId, balance, site }) {
  if (!teamsConfigured()) return { sent: false }
  const hours = Math.round((-balance / 60) * 100) / 100
  return sendSafe(card({
    title: `⏳ Strippenkaart op: ${await clientName(clientId)}`,
    tone: 'waarschuwing',
    text: `Het saldo is nu negatief (tekort ${String(hours).replace('.', ',')} uur). Tijd om uren bij te kopen?`,
    url: site || SITE() || undefined
  }), 'strippenkaart')
}

const LEVEL_RANK = { bijna: 1, verlopen: 2 }

// Controleert open tickets op (bijna) verlopen SLA en stuurt één bericht per niveau per deadline.
export async function checkSlaAlerts({ site, now = Date.now() } = {}) {
  if (!teamsConfigured()) return { checked: false, sent: 0 }
  const supabase = getSupabase()
  const { data, error } = await supabase.from('tickets').select('*')
  if (error) throw error
  const open = (data || []).filter(t => t.due_at && !CLOSED_STATUSES.includes(t.status) && t.status !== PAUSE_STATUS)
  // Kolommen nog niet aangemaakt (SQL 21)? Dan niets doen, anders volgt elke controle opnieuw een bericht.
  if (open.length && !('sla_alert_level' in open[0])) return { checked: false, sent: 0, reason: 'SQL 21 nog niet uitgevoerd' }

  let sent = 0
  for (const t of open) {
    const left = Date.parse(t.due_at) - now
    const level = left < 0 ? 'verlopen' : left <= WARN_MINUTES * 60000 ? 'bijna' : null
    if (!level) continue
    const sameDeadline = t.sla_alert_due && Date.parse(t.sla_alert_due) === Date.parse(t.due_at)
    if (sameDeadline && LEVEL_RANK[t.sla_alert_level] >= LEVEL_RANK[level]) continue

    const result = await sendSafe(card({
      title: level === 'verlopen'
        ? `⛔ SLA verlopen: #${t.id} ${t.title}`
        : `⚠️ SLA verloopt binnen ${Math.max(1, Math.round(left / 60000))} min: #${t.id} ${t.title}`,
      tone: level === 'verlopen' ? 'kritiek' : 'waarschuwing',
      facts: [
        { title: 'Klant', value: await clientName(t.client_id) },
        { title: 'Prioriteit', value: t.priority },
        { title: 'Deadline', value: nlTime(t.due_at) },
        { title: 'Toegewezen aan', value: (await personName(t.assigned_to)) || 'Niemand' }
      ],
      url: ticketUrl(site, t.id)
    }), 'SLA')
    if (result.sent) {
      await supabase.from('tickets').update({ sla_alert_due: t.due_at, sla_alert_level: level }).eq('id', t.id)
      sent++
    }
  }
  return { checked: true, sent }
}

// Hooguit eens per 5 minuten per server-instantie (de ticketlijst wordt elke 30 s ververst).
let lastSlaCheck = 0
export async function maybeCheckSla(site) {
  if (!teamsConfigured() || Date.now() - lastSlaCheck < 5 * 60000) return
  lastSlaCheck = Date.now()
  try {
    await checkSlaAlerts({ site })
  } catch (err) {
    console.error('SLA-controle mislukt:', err.message)
  }
}
export function resetSlaThrottle() { lastSlaCheck = 0 }

const MILESTONES = new Set([30, 14, 7, 3, 1, 0])

// De ochtendsamenvatting voor het hele team.
export async function buildDailySummary({ site, now = new Date() } = {}) {
  const supabase = getSupabase()
  const today = dateNL(now)
  const [{ data: tickets }, { data: profiles }, { data: clients }, visits, expiring] = await Promise.all([
    supabase.from('tickets').select('*'),
    supabase.from('profiles').select('id, full_name, email, role, active'),
    supabase.from('clients').select('id, name'),
    supabase.from('visits').select('*'),
    expiringItems({ today }).catch(() => [])
  ])
  const clientOf = new Map((clients || []).map(c => [c.id, c.name]))
  const nameOf = id => { const p = (profiles || []).find(x => x.id === id); return p ? p.full_name || p.email : 'Niemand' }
  const open = (tickets || []).filter(t => !CLOSED_STATUSES.includes(t.status))
  const label = t => `#${t.id} ${t.title}${t.client_id ? ` – ${clientOf.get(t.client_id) || ''}` : ''}`
  const overdue = open.filter(t => t.due_at && t.status !== PAUSE_STATUS && Date.parse(t.due_at) < now.getTime())
  const dueToday = open.filter(t => t.due_at && t.status !== PAUSE_STATUS && Date.parse(t.due_at) >= now.getTime() && dateNL(t.due_at) === today)
  const unassigned = open.filter(t => !t.assigned_to)
  const todaysVisits = (visits.error ? [] : visits.data || []).filter(v => dateNL(v.starts_at) === today)
    .sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1))
  const timeOf = iso => new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

  const people = (profiles || []).filter(p => p.active !== false).map(p => {
    const mine = open.filter(t => t.assigned_to === p.id)
    const late = mine.filter(t => overdue.includes(t)).length
    const v = todaysVisits.filter(x => x.user_id === p.id).map(x => `${timeOf(x.starts_at)} ${clientOf.get(x.client_id) || 'bezoek'}`)
    return `**${p.full_name || p.email}**: ${mine.length} open${late ? `, ${late} te laat` : ''}${v.length ? ` · bezoeken: ${v.join(', ')}` : ''}`
  })
  const max = (list, n = 8) => (list.length > n ? [...list.slice(0, n), `… en ${list.length - n} meer`] : list)
  const expiringLines = expiring
    .filter(i => i.days_left === null || i.days_left < 0 || MILESTONES.has(i.days_left))
    .map(i => `${i.label}${i.client_name ? ` (${i.client_name})` : ''}: ${i.days_left === null ? i.error : i.days_left < 0 ? `${-i.days_left} dagen verlopen` : i.days_left === 0 ? 'verloopt vandaag' : `nog ${i.days_left} dagen`}`)

  const dayName = new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  return card({
    title: `☀️ Goedemorgen! Overzicht voor ${dayName}`,
    text: `${open.length} open tickets · ${overdue.length} te laat · ${unassigned.length} niet toegewezen`,
    sections: [
      { title: `Te laat (${overdue.length})`, lines: max(overdue.map(t => `${label(t)} (${nameOf(t.assigned_to)})`)) },
      { title: `Deadline vandaag (${dueToday.length})`, lines: max(dueToday.map(t => `${label(t)} – ${timeOf(t.due_at)} (${nameOf(t.assigned_to)})`)) },
      { title: `Niet toegewezen (${unassigned.length})`, lines: max(unassigned.map(label), 5) },
      { title: 'Per collega', lines: people },
      ...(expiringLines.length ? [{ title: 'Verloopt binnenkort', lines: max(expiringLines) }] : [])
    ],
    url: site || SITE() || undefined
  })
}

// Alleen op werkdagen (geen weekend, feestdag of vrije dag).
export async function sendDailySummary({ site, now = new Date(), force = false } = {}) {
  if (!teamsConfigured()) return { status: 'overgeslagen', detail: 'TEAMS_WEBHOOK_URL is niet ingesteld' }
  const today = dateNL(now)
  const weekday = new Date(today + 'T12:00:00Z').getUTCDay()
  let isOffDay
  try { isOffDay = await loadIsOffDay() } catch { isOffDay = makeIsOffDay() }
  if (!force && (weekday === 0 || weekday === 6 || isOffDay(today))) return { status: 'overgeslagen', detail: 'Geen werkdag' }
  await postToTeams(await buildDailySummary({ site, now }))
  return { status: 'ok', detail: 'Samenvatting verstuurd' }
}
