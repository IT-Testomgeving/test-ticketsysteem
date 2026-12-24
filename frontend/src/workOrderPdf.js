// Werkbon als PDF (in de browser, net als het maandoverzicht).
import { loadLogo } from './monthReport.js'
import { formatMinutes } from './time.js'

const NAVY = [16, 29, 53]
const LIME = [212, 223, 0]
const dmy = iso => String(iso).slice(0, 10).split('-').reverse().join('-')

export function workOrderFileName(wo) {
  const client = (wo.client?.name || 'zonder klant').normalize('NFKD').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim()
  return `Werkbon ${wo.number} ${client}.pdf`
}

export async function buildWorkOrderPdf(wo) {
  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([import('jspdf'), import('jspdf-autotable'), loadLogo()])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const m = 15

  if (logo) doc.addImage(logo.dataUrl, 'PNG', m, 12, (logo.w / logo.h) * 14, 14)
  else doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(...NAVY).text('ICTmyday', m, 22)
  doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(...NAVY).text('Werkbon', W - m, 18, { align: 'right' })
  doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(60).text(wo.number, W - m, 24, { align: 'right' })
  doc.setDrawColor(...LIME).setLineWidth(1).line(m, 30, W - m, 30)

  let y = 38
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...NAVY).text(wo.client?.name || 'Geen klant', m, y)
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(70)
  if (wo.client?.client_number) { y += 5; doc.text(`Klantnummer: ${wo.client.client_number}`, m, y) }
  if (wo.client?.address) { y += 5; doc.text(wo.client.address, m, y) }
  const right = [`Datum: ${dmy(wo.work_date)}`, `Ticket: #${wo.ticket_id}${wo.ticket?.title ? ` ${wo.ticket.title}` : ''}`, `Monteur: ${wo.engineer}`, `Tijd: ${formatMinutes(wo.minutes)}`]
  right.forEach((line, i) => doc.text(doc.splitTextToSize(line, 80)[0], W - m, 38 + i * 5, { align: 'right' }))
  y = Math.max(y, 38 + right.length * 5) + 8

  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...NAVY).text('Uitgevoerde werkzaamheden', m, y)
  y += 6
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(30)
  const lines = doc.splitTextToSize(wo.performed, W - 2 * m)
  doc.text(lines, m, y)
  y += lines.length * 4.6 + 6

  if (wo.materials?.length) {
    autoTable(doc, {
      startY: y,
      head: [['Materiaal', 'Aantal']],
      body: wo.materials.map(x => [x.description, String(x.quantity).replace('.', ',')]),
      margin: { left: m, right: m },
      styles: { fontSize: 9, cellPadding: 2 },
      headStyles: { fillColor: NAVY, textColor: 255 },
      columnStyles: { 1: { halign: 'right', cellWidth: 25 } }
    })
    y = doc.lastAutoTable.finalY + 10
  }

  if (y > 230) { doc.addPage(); y = 20 }
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...NAVY).text('Akkoord klant', m, y)
  y += 4
  doc.setDrawColor(200).setLineWidth(0.3).rect(m, y, 80, 32)
  try { doc.addImage(wo.signature, 'PNG', m + 2, y + 2, 76, 28) } catch { /* handtekening niet leesbaar */ }
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(60)
  doc.text(`${wo.signer_name}, ondertekend op ${new Date(wo.signed_at).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' })}`, m, y + 38)

  const h = doc.internal.pageSize.getHeight()
  doc.setFontSize(8).setTextColor(120).text('ICTmyday', m, h - 8)
  return doc
}
