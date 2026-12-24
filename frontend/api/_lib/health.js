// Klantgezondheid: per klant een signaal (goed, aandacht, risico) met de redenen erbij.
import { getSupabase, methodNotAllowed, dbError } from './supabase.js'
import { requireUser } from './auth.js'
import { CLOSED_STATUSES } from './sla.js'
import { dateNL, fetchContracts, activeContract } from './contracts.js'
import { expiringItems } from './expiry.js'
import { bundleSummaries } from './bundles.js'

const DAY = 86400000

// Pure berekening, zodat hij los te testen is.
// input: { clientIds, tickets, contracts, expiring, bundles (Map), today, now }
export function computeHealth({ clientIds, tickets, contracts, expiring, bundles, today, now = Date.now() }) {
  const since30 = new Date(now - 30 * DAY).toISOString()
  const since120 = new Date(now - 120 * DAY).toISOString()
  const since90 = new Date(now - 90 * DAY).toISOString()
  const nowIso = new Date(now).toISOString()
  const in30 = dateNL(now + 30 * DAY)
  const result = []

  for (const clientId of clientIds) {
    const own = tickets.filter(t => t.client_id === clientId)
    const reasons = []
    const add = (level, kind, text) => reasons.push({ level, kind, text })

    // Veel tickets: laatste 30 dagen vergeleken met het gemiddelde van de 90 dagen daarvoor.
    const recent = own.filter(t => t.created_at >= since30).length
    const before = own.filter(t => t.created_at >= since120 && t.created_at < since30).length
    const avg = before / 3
    if (recent >= 5 && recent >= 2 * Math.max(avg, 1)) {
      add(recent >= 10 ? 'risico' : 'aandacht', 'tickets', `${recent} tickets in 30 dagen (normaal ${Math.round(avg)})`)
    }

    const open = own.filter(t => !CLOSED_STATUSES.includes(t.status))
    const critical = open.filter(t => t.priority === 'Kritiek').length
    if (critical) add('risico', 'kritiek', `${critical} kritiek${critical === 1 ? ' ticket' : 'e tickets'} open`)
    const overdue = open.filter(t => t.due_at && !t.sla_paused_at && t.due_at < nowIso).length
    if (overdue) add(overdue >= 3 ? 'risico' : 'aandacht', 'sla', `${overdue} ${overdue === 1 ? 'ticket' : 'tickets'} over de SLA`)

    // Tevredenheid in de laatste 90 dagen.
    const rated = own.filter(t => t.satisfaction && t.satisfaction_at && t.satisfaction_at >= since90)
    const negative = rated.filter(t => t.satisfaction === 'negatief').length
    if (negative >= 2 && negative / rated.length >= 0.3) add('risico', 'tevredenheid', `${negative} van ${rated.length} beoordelingen ontevreden (90 dagen)`)
    else if (negative >= 1) add('aandacht', 'tevredenheid', `${negative} ontevreden beoordeling${negative === 1 ? '' : 'en'} (90 dagen)`)

    // Contract
    const current = activeContract(contracts, clientId, today)
    if (!current) {
      const future = contracts.some(c => c.client_id === clientId && c.start_date > today)
      if (!future && own.some(t => t.created_at >= since90)) add('aandacht', 'contract', 'Geen actief contract')
    } else if (current.end_date && current.end_date <= in30) {
      add('aandacht', 'contract', `Contract "${current.name}" loopt af op ${current.end_date.split('-').reverse().join('-')}`)
    }

    // Strippenkaart
    const bundle = bundles.get(clientId)
    if (bundle) {
      if (bundle.balance < 0) add('risico', 'strippen', 'Strippenkaart staat negatief')
      else if (bundle.purchased && bundle.balance < 0.15 * bundle.purchased) add('aandacht', 'strippen', 'Strippenkaart bijna op')
    }

    // Verloopt binnenkort (licenties, domeinen, SSL, garantie)
    const soon = expiring.filter(x => x.client_id === clientId && (x.days_left === null || x.days_left <= 30))
    const expired = soon.filter(x => x.days_left !== null && x.days_left < 0 && !x.auto_renew).length
    if (expired) add('risico', 'verloopt', `${expired} ${expired === 1 ? 'item is' : 'items zijn'} verlopen`)
    const coming = soon.length - expired
    if (coming) add('aandacht', 'verloopt', `${coming} ${coming === 1 ? 'item verloopt' : 'items verlopen'} binnen 30 dagen`)

    const status = reasons.some(r => r.level === 'risico') ? 'risico' : reasons.length ? 'aandacht' : 'goed'
    reasons.sort((a, b) => (a.level === b.level ? 0 : a.level === 'risico' ? -1 : 1))
    result.push({ client_id: clientId, status, reasons })
  }
  return result
}

// GET /api/clients/health -> signaal per actieve klant
export async function clientsHealth(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return
    const supabase = getSupabase()
    const [clients, tickets, contracts, expiring, bundles] = await Promise.all([
      supabase.from('clients').select('id, active'),
      supabase.from('tickets').select('id, client_id, status, priority, created_at, due_at, sla_paused_at, satisfaction, satisfaction_at'),
      fetchContracts(),
      expiringItems({ days: 30 }).catch(() => []),
      bundleSummaries()
    ])
    if (clients.error) return dbError(res, clients.error)
    if (tickets.error) return dbError(res, tickets.error)
    const iso = v => (v ? new Date(v).toISOString() : v)
    const rows = tickets.data.filter(t => t.client_id).map(t => ({
      ...t, created_at: iso(t.created_at), due_at: iso(t.due_at), satisfaction_at: iso(t.satisfaction_at)
    }))
    const result = computeHealth({
      clientIds: clients.data.filter(c => c.active).map(c => c.id),
      tickets: rows,
      contracts: contracts.contracts,
      expiring,
      bundles,
      today: dateNL(Date.now())
    })
    return res.status(200).json(result)
  } catch (err) {
    return dbError(res, err)
  }
}
