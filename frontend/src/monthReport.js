import { apiFetch, readError } from './auth.js'
import { formatMinutes, euro } from './contracts.js'

const NAVY = [16, 29, 53]
const LIME = [212, 223, 0]
const dmy = iso => iso.split('-').reverse().join('-')
const monthName = month => new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${month}-01T00:00:00Z`))

// Bestandsnaam met alleen letters, cijfers, spaties en . _ -
export function reportFileName(clientName, month) {
  const safe = clientName.normalize('NFKD').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim() || 'klant'
  return `Urenoverzicht ${safe} ${month}.pdf`
}

export async function loadLogo() {
  try {
    const blob = await (await fetch('/ictmyday-logo.png')).blob()
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
    const size = await new Promise(resolve => {
      const img = new Image()
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => resolve(null)
      img.src = dataUrl
    })
    return size ? { dataUrl, ...size } : null
  } catch {
    return null
  }
}

// Bouwt de PDF; geeft een jsPDF-document terug.
export async function buildMonthReport(report) {
  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([import('jspdf'), import('jspdf-autotable'), loadLogo()])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 15

  // Kop: logo links, titel rechts
  if (logo) {
    const h = 14
    doc.addImage(logo.dataUrl, 'PNG', margin, 12, (logo.w / logo.h) * h, h)
  } else {
    doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(...NAVY).text('ICTmyday', margin, 22)
  }
  doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(...NAVY)
  doc.text('Urenoverzicht', pageWidth - margin, 18, { align: 'right' })
  doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(60)
  doc.text(monthName(report.month), pageWidth - margin, 24, { align: 'right' })
  doc.setDrawColor(...LIME).setLineWidth(1).line(margin, 30, pageWidth - margin, 30)

  // Klant en contract
  let y = 38
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...NAVY).text(report.client.name, margin, y)
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(70)
  if (report.client.client_number) { y += 5; doc.text(`Klantnummer: ${report.client.client_number}`, margin, y) }
  if (report.client.address) { y += 5; doc.text(report.client.address, margin, y) }
  y += 5
  doc.text(`Periode: ${dmy(report.from)} t/m ${dmy(report.to)}`, margin, y)
  for (const c of report.contracts) {
    y += 5
    const rate = c.hourly_rate !== null ? `, ${euro(c.hourly_rate)} per uur excl. btw` : ''
    doc.text(`Contract: ${c.name} (${c.type}${rate})`, margin, y)
  }

  // Urenregels
  const priced = report.lines.some(l => l.rate !== null)
  const head = [['Datum', 'Ticket', 'Collega', 'Omschrijving', 'Tijd', ...(priced ? ['Bedrag'] : [])]]
  const body = report.lines.map(l => [
    dmy(l.work_date),
    `#${l.ticket_id} ${l.ticket_title}`,
    l.user_name,
    l.description + (l.billable ? '' : (l.description ? ' ' : '') + '(niet factureerbaar)'),
    formatMinutes(l.minutes),
    ...(priced ? [l.amount !== null ? euro(l.amount) : '–'] : [])
  ])
  autoTable(doc, {
    startY: y + 6,
    head,
    body: body.length ? body : [[{ content: 'Geen uren geboekt in deze maand.', colSpan: head[0].length }]],
    theme: 'striped',
    styles: { fontSize: 8.5, cellPadding: 1.8, textColor: 30 },
    headStyles: { fillColor: NAVY, textColor: 255 },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 42 },
      2: { cellWidth: 24 },
      4: { cellWidth: 20, halign: 'right' },
      ...(priced ? { 5: { cellWidth: 22, halign: 'right' } } : {})
    },
    didParseCell: data => {
      const line = report.lines[data.row.index]
      if (data.section === 'body' && line && !line.billable) {
        data.cell.styles.textColor = 120
        data.cell.styles.fontStyle = 'italic'
      }
    },
    margin: { left: margin, right: margin }
  })

  // Totalen
  const t = report.totals
  const totals = [
    ['Totaal geboekt', formatMinutes(t.minutes)],
    ['Factureerbaar', formatMinutes(t.billable_minutes)],
    ['Niet factureerbaar', formatMinutes(t.non_billable_minutes)]
  ]
  if (t.amount !== null) totals.push(['Bedrag factureerbaar (excl. btw)', euro(t.amount)])
  if (t.unpriced_billable_minutes > 0 && t.amount !== null) totals.push(['Factureerbaar zonder tarief', formatMinutes(t.unpriced_billable_minutes)])
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 6,
    body: totals,
    theme: 'plain',
    styles: { fontSize: 9.5, cellPadding: 1.2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 70 }, 1: { halign: 'right', cellWidth: 35 } },
    tableWidth: 105,
    margin: { left: pageWidth - margin - 105 }
  })

  // Strippenkaart
  if (report.bundle) {
    const b = report.bundle
    const fmt = m => (m < 0 ? `-${formatMinutes(-m)}` : formatMinutes(m))
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 6,
      head: [[{ content: 'Strippenkaart', colSpan: 2 }]],
      body: [
        [`Saldo op ${dmy(report.from)}`, fmt(b.opening)],
        ['Bijgekocht deze maand', formatMinutes(b.bought)],
        ['Verbruikt deze maand (factureerbaar)', formatMinutes(b.used)],
        [b.closing < 0 ? `Tekort op ${dmy(report.to)}` : `Saldo op ${dmy(report.to)}`, fmt(b.closing)]
      ],
      theme: 'grid',
      styles: { fontSize: 9.5, cellPadding: 1.6 },
      headStyles: { fillColor: NAVY, textColor: 255 },
      columnStyles: { 0: { cellWidth: 70 }, 1: { halign: 'right', cellWidth: 35, fontStyle: 'bold' } },
      tableWidth: 105,
      margin: { left: pageWidth - margin - 105 }
    })
  }

  // Voettekst op elke pagina
  const made = dmy(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date()))
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(120)
    const h = doc.internal.pageSize.getHeight()
    doc.text(`ICTmyday - opgemaakt op ${made}`, margin, h - 8)
    doc.text(`Pagina ${i} van ${pages}`, pageWidth - margin, h - 8, { align: 'right' })
  }
  return doc
}

export async function downloadMonthReport(clientId, month) {
  const response = await apiFetch(`/api/clients/${clientId}/report?month=${month}`)
  if (!response.ok) throw new Error(await readError(response, 'Maandoverzicht ophalen mislukt.'))
  const report = await response.json()
  const doc = await buildMonthReport(report)
  doc.save(reportFileName(report.client.name, report.month))
  return report
}
