import { test } from 'node:test'
import assert from 'node:assert/strict'

const { addBusinessMinutes, dueDateFor } = await import(process.cwd() + '/api/_lib/sla.js')
// Lokale NL-tijd als ISO met offset, zodat de verwachting leesbaar is.
const nl = (date) => new Intl.DateTimeFormat('nl-NL', {
  timeZone: 'Europe/Amsterdam', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(date).replace(',', '')

test('werktijd-deadlines', () => {
  // ma 21 dec 2026 10:00 NL = 09:00Z (wintertijd)
  assert.equal(nl(addBusinessMinutes('2026-12-21T09:00:00Z', 240)), 'ma 21-12 14:00')
  // Kritiek om 15:00 -> 2 uur vandaag, 2 uur morgen vanaf 8:30
  assert.equal(nl(addBusinessMinutes('2026-12-21T14:00:00Z', 240)), 'di 22-12 10:30')
  // Vrijdag 16:00 + 4 uur -> maandag 11:30
  assert.equal(nl(addBusinessMinutes('2026-12-25T15:00:00Z', 240)), 'ma 28-12 11:30')
  // Zaterdag -> maandag 8:30 + 4 uur
  assert.equal(nl(addBusinessMinutes('2026-12-26T12:00:00Z', 240)), 'ma 28-12 12:30')
  // Zondagavond laat
  assert.equal(nl(addBusinessMinutes('2026-12-27T22:30:00Z', 60)), 'ma 28-12 09:30')
  // Voor 8:30
  assert.equal(nl(addBusinessMinutes('2026-12-21T05:00:00Z', 30)), 'ma 21-12 09:00')
  // Na 17:00
  assert.equal(nl(addBusinessMinutes('2026-12-21T18:00:00Z', 30)), 'di 22-12 09:00')
  // Precies 17:00 + 0 rest: Hoog (1 werkdag) om 8:30 -> 17:00 dezelfde dag
  assert.equal(nl(addBusinessMinutes('2026-12-21T07:30:00Z', 510)), 'ma 21-12 17:00')
  // Normaal: 3 werkdagen vanaf ma 10:00 -> do 10:00
  assert.equal(nl(new Date(dueDateFor('Normaal', '2026-12-21T09:00:00Z'))), 'do 24-12 10:00')
  // Laag: 5 werkdagen vanaf ma 10:00 -> ma 10:00 week erna
  assert.equal(nl(new Date(dueDateFor('Laag', '2026-12-21T09:00:00Z'))), 'ma 28-12 10:00')
  // Zomertijd-overgang (zo 29 mrt 2026): vr 27 mrt 16:00 (15:00Z) + 4 uur -> ma 30 mrt 11:30 zomertijd
  assert.equal(nl(addBusinessMinutes('2026-03-27T15:00:00Z', 240)), 'ma 30-03 11:30')
  assert.equal(addBusinessMinutes('2026-03-27T15:00:00Z', 240).toISOString(), '2026-03-30T09:30:00.000Z')
  // Wintertijd-overgang (zo 25 okt 2026)
  assert.equal(addBusinessMinutes('2026-10-23T14:00:00Z', 240).toISOString(), '2026-10-26T10:30:00.000Z')
  assert.equal(dueDateFor('Onbekend', '2026-12-21T09:00:00Z'), null)
})
