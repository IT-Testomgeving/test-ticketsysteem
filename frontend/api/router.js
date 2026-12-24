// Eén Vercel-functie voor de hele API (het Hobby-plan staat max. 12 functies toe).
// vercel.json stuurt /api/<pad> hierheen als /api/router?__path=<pad>.
import health from './_routes/health.js'
import config from './_routes/config.js'
import me from './_routes/me.js'
import notifications from './_routes/notifications.js'
import categories from './_routes/categories/index.js'
import category from './_routes/categories/[id].js'
import tickets from './_routes/tickets/index.js'
import ticket from './_routes/tickets/[id]/index.js'
import ticketStatus from './_routes/tickets/[id]/status.js'
import ticketAssign from './_routes/tickets/[id]/assign.js'
import ticketComments from './_routes/tickets/[id]/comments.js'
import ticketAttachments from './_routes/tickets/[id]/attachments/index.js'
import ticketAttachmentConfirm from './_routes/tickets/[id]/attachments/confirm.js'
import attachment from './_routes/attachments/[id].js'
import users from './_routes/users/index.js'
import user from './_routes/users/[id]/index.js'
import userInvite from './_routes/users/[id]/invite.js'
import clients from './_routes/clients/index.js'
import client from './_routes/clients/[id]/index.js'
import clientContacts from './_routes/clients/[id]/contacts.js'
import contact from './_routes/contacts/[id].js'
import daysOff from './_routes/days-off.js'
import ticketSatisfaction from './_routes/tickets/[id]/satisfaction.js'
import ticketTime from './_routes/tickets/[id]/time.js'
import timeEntries from './_routes/time/index.js'
import timeEntry from './_routes/time/[id].js'
import ticketLinks from './_routes/tickets/[id]/links.js'
import link from './_routes/links/[id].js'
import assets from './_routes/assets/index.js'
import asset from './_routes/assets/[id].js'
import ticketAssets from './_routes/tickets/[id]/assets.js'
import kb from './_routes/kb/index.js'
import kbArticle from './_routes/kb/[id].js'
import recurring from './_routes/recurring/index.js'
import recurringTask from './_routes/recurring/[id].js'
import recurringRun from './_routes/recurring/run.js'
import cronDaily from './_routes/cron/daily.js'
import cronLog from './_routes/cron/log.js'
import backupExport from './_routes/backup/export.js'
import clientContracts from './_routes/clients/[id]/contracts.js'
import contract from './_routes/contracts/[id].js'
import clientBundles from './_routes/clients/[id]/bundles.js'
import bundle from './_routes/bundles/[id].js'
import clientReport from './_routes/clients/[id]/report.js'
import clientLicenses from './_routes/clients/[id]/licenses.js'
import license from './_routes/licenses/[id].js'
import clientDomains from './_routes/clients/[id]/domains.js'
import domain from './_routes/domains/[id]/index.js'
import domainCheck from './_routes/domains/[id]/check.js'
import expiring from './_routes/expiring.js'
import templates from './_routes/templates/index.js'
import template from './_routes/templates/[id].js'
import ticketChecklist from './_routes/tickets/[id]/checklist.js'
import checklistItem from './_routes/checklist/[id].js'
import visits from './_routes/visits/index.js'
import visit from './_routes/visits/[id].js'
import calendarToken from './_routes/calendar/token.js'
import calendarFeed from './_routes/calendar/[token].js'
import teamsStatus from './_routes/teams/status.js'
import teamsTest from './_routes/teams/test.js'
import teamsSummary from './_routes/teams/summary.js'
import views from './_routes/views/index.js'
import view from './_routes/views/[id].js'
import timer from './_routes/timer/index.js'
import timerStop from './_routes/timer/stop.js'
import inbox from './_routes/inbox.js'
import ticketMerge from './_routes/tickets/[id]/merge.js'
import clientDocs from './_routes/clients/[id]/docs.js'
import clientDocPages from './_routes/clients/[id]/doc-pages.js'
import docPage from './_routes/doc-pages/[id].js'
import clientSuppliers from './_routes/clients/[id]/suppliers.js'
import supplier from './_routes/suppliers/[id].js'
import clientPasswordRefs from './_routes/clients/[id]/password-refs.js'
import passwordRef from './_routes/password-refs/[id].js'
import projectsRoute from './_routes/projects/index.js'
import projectRoute from './_routes/projects/[id]/index.js'
import projectPhases from './_routes/projects/[id]/phases.js'
import projectTickets from './_routes/projects/[id]/tickets.js'
import phaseRoute from './_routes/phases/[id].js'
import ticketProject from './_routes/tickets/[id]/project.js'
import projectTemplates from './_routes/project-templates/index.js'
import projectTemplate from './_routes/project-templates/[id].js'
import billingRoute from './_routes/billing/index.js'
import billingInvoice from './_routes/billing/invoice.js'
import absencesRoute from './_routes/absences/index.js'
import absenceRoute from './_routes/absences/[id].js'
import workloadRoute from './_routes/workload.js'
import auditRoute from './_routes/audit.js'
import ticketLabels from './_routes/tickets/[id]/labels.js'
import clientsHealth from './_routes/clients/health.js'
import ticketWorkOrders from './_routes/tickets/[id]/work-orders.js'
import workOrderRoute from './_routes/work-orders/[id].js'
import { withAudit } from './_lib/audit.js'

// De eerste passende route wint: vaste paden (bijv. recurring/run) vóór :id-routes.
export const ROUTES = [
  ['health', health],
  ['config', config],
  ['me', me],
  ['notifications', notifications],
  ['categories', categories],
  ['categories/:id', category],
  ['tickets', tickets],
  ['tickets/:id', ticket],
  ['tickets/:id/status', ticketStatus],
  ['tickets/:id/assign', ticketAssign],
  ['tickets/:id/comments', ticketComments],
  ['tickets/:id/attachments', ticketAttachments],
  ['tickets/:id/attachments/confirm', ticketAttachmentConfirm],
  ['attachments/:id', attachment],
  ['users', users],
  ['users/:id', user],
  ['users/:id/invite', userInvite],
  ['clients', clients],
  ['clients/health', clientsHealth],
  ['clients/:id', client],
  ['clients/:id/contacts', clientContacts],
  ['contacts/:id', contact],
  ['days-off', daysOff],
  ['tickets/:id/satisfaction', ticketSatisfaction],
  ['tickets/:id/time', ticketTime],
  ['time', timeEntries],
  ['time/:id', timeEntry],
  ['tickets/:id/links', ticketLinks],
  ['links/:id', link],
  ['assets', assets],
  ['assets/:id', asset],
  ['tickets/:id/assets', ticketAssets],
  ['kb', kb],
  ['kb/:id', kbArticle],
  ['recurring', recurring],
  ['recurring/run', recurringRun],
  ['recurring/:id', recurringTask],
  ['cron/daily', cronDaily],
  ['cron/log', cronLog],
  ['backup/export', backupExport],
  ['clients/:id/contracts', clientContracts],
  ['contracts/:id', contract],
  ['clients/:id/bundles', clientBundles],
  ['bundles/:id', bundle],
  ['clients/:id/report', clientReport],
  ['clients/:id/licenses', clientLicenses],
  ['licenses/:id', license],
  ['clients/:id/domains', clientDomains],
  ['clients/:id/docs', clientDocs],
  ['clients/:id/doc-pages', clientDocPages],
  ['doc-pages/:id', docPage],
  ['clients/:id/suppliers', clientSuppliers],
  ['suppliers/:id', supplier],
  ['clients/:id/password-refs', clientPasswordRefs],
  ['password-refs/:id', passwordRef],
  ['projects', projectsRoute],
  ['projects/:id', projectRoute],
  ['projects/:id/phases', projectPhases],
  ['projects/:id/tickets', projectTickets],
  ['phases/:id', phaseRoute],
  ['tickets/:id/project', ticketProject],
  ['project-templates', projectTemplates],
  ['project-templates/:id', projectTemplate],
  ['billing', billingRoute],
  ['billing/invoice', billingInvoice],
  ['absences', absencesRoute],
  ['absences/:id', absenceRoute],
  ['workload', workloadRoute],
  ['audit', auditRoute],
  ['tickets/:id/labels', ticketLabels],
  ['tickets/:id/work-orders', ticketWorkOrders],
  ['work-orders/:id', workOrderRoute],
  ['domains/:id', domain],
  ['domains/:id/check', domainCheck],
  ['expiring', expiring],
  ['templates', templates],
  ['templates/:id', template],
  ['tickets/:id/checklist', ticketChecklist],
  ['checklist/:id', checklistItem],
  ['visits', visits],
  ['visits/:id', visit],
  ['calendar/token', calendarToken],
  ['calendar/:token', calendarFeed],
  ['teams/status', teamsStatus],
  ['teams/test', teamsTest],
  ['teams/summary', teamsSummary],
  ['views', views],
  ['views/:id', view],
  ['timer', timer],
  ['timer/stop', timerStop],
  ['inbox', inbox],
  ['tickets/:id/merge', ticketMerge]
].map(([pattern, handler]) => [pattern.split('/'), handler])

export function match(path) {
  const parts = String(path || '').split('/').filter(Boolean)
  for (const [pattern, handler] of ROUTES) {
    if (pattern.length !== parts.length) continue
    const params = {}
    const ok = pattern.every((segment, i) => {
      if (segment.startsWith(':')) {
        params[segment.slice(1)] = decodeURIComponent(parts[i])
        return true
      }
      return segment === parts[i]
    })
    if (ok) return { handler, params, pattern: pattern.join('/') }
  }
  return null
}

export default async function router(req, res) {
  const { __path, ...query } = req.query || {}
  const path = Array.isArray(__path) ? __path.join('/') : __path
  const found = match(path)

  if (!found) return res.status(404).json({ error: 'Onbekende API-route' })

  // Parameters uit het pad gaan voor (voorkomt ?id=... in de querystring).
  req.query = { ...query, ...found.params }
  return withAudit(found.pattern, found.handler, req, res)
}
