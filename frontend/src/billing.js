// Hulpfuncties voor de facturatiepagina.
import { decimalHours } from './time.js'

export const euro = n => (n === null || n === undefined ? '–' : n.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' }))
const money = n => (n === null || n === undefined ? '' : n.toFixed(2).replace('.', ','))

// Vorige maand als JJJJ-MM (je factureert na afloop van een maand).
export function previousMonth(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })
}

// CSV voor het boekhoudpakket: puntkomma, decimale komma, UTF-8 met BOM.
export function billingCsv(lines) {
  const escape = value => {
    const text = String(value ?? '')
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const header = ['Klant', 'Klantnummer', 'Datum', 'Ticket', 'Titel', 'Medewerker', 'Omschrijving', 'Uren', 'Afrekenwijze', 'Contract', 'Tarief', 'Bedrag', 'Gefactureerd', 'Factuurnummer']
  const rows = lines.map(l => [
    l.client_name, l.client_number || '', l.work_date, l.ticket_id, l.ticket_title, l.user_name, l.description,
    decimalHours(l.minutes), l.method, l.contract_name || '', money(l.rate), money(l.amount),
    l.invoiced_at ? 'ja' : 'nee', l.invoice_ref || ''
  ])
  return '\uFEFF' + [header, ...rows].map(r => r.map(escape).join(';')).join('\r\n') + '\r\n'
}

export function slug(text) {
  return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'klant'
}
