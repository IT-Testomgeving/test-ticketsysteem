import { test } from 'node:test'
import assert from 'node:assert/strict'

const { addBusinessMinutes, dueDateFor, dutchHolidays, makeIsOffDay, businessMinutesBetween } = await import(process.cwd() + '/api/_lib/sla.js')
// Lokale NL-tijd als ISO met offset, zodat de verwachting leesbaar is.
const nl = (date) => new Intl.DateTimeFormat('nl-NL', {
  timeZone: 'Europe/Amsterdam', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(date).replace(',', '')

test('werktijd-deadlines', () => {
  // ma 21 dec 2026 10:00 NL = 09:00Z (wintertijd)
  assert.equal(nl(addBusinessMinutes('2026-12-21T09:00:00Z', 240)), 'ma 21-12 14:00')
  // Kritiek om 15:00 -> 2 uur vandaag, 2 uur morgen vanaf 8:30
  assert.equal(nl(addBusinessMinutes('2026-12-21T14:00:00Z', 240)), 'di 22-12 10:30')
  // Donderdag 24 dec 16:00 + 4 uur -> vrijdag 25 (Kerst) en weekend overslaan -> maandag 11:30
  assert.equal(nl(addBusinessMinutes('2026-12-24T15:00:00Z', 240)), 'ma 28-12 11:30')
  // Op eerste kerstdag aangemaakt -> telt vanaf maandag 8:30
  assert.equal(nl(addBusinessMinutes('2026-12-25T15:00:00Z', 240)), 'ma 28-12 12:30')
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
  // Laag: 5 werkdagen vanaf ma 21 dec 10:00, Kerst (vr 25) telt niet -> di 29 dec 10:00
  assert.equal(nl(new Date(dueDateFor('Laag', '2026-12-21T09:00:00Z'))), 'di 29-12 10:00')
  // Zomertijd-overgang (zo 29 mrt 2026): vr 27 mrt 16:00 (15:00Z) + 4 uur -> ma 30 mrt 11:30 zomertijd
  assert.equal(nl(addBusinessMinutes('2026-03-27T15:00:00Z', 240)), 'ma 30-03 11:30')
  assert.equal(addBusinessMinutes('2026-03-27T15:00:00Z', 240).toISOString(), '2026-03-30T09:30:00.000Z')
  // Wintertijd-overgang (zo 25 okt 2026)
  assert.equal(addBusinessMinutes('2026-10-23T14:00:00Z', 240).toISOString(), '2026-10-26T10:30:00.000Z')
  assert.equal(dueDateFor('Onbekend', '2026-12-21T09:00:00Z'), null)
})

test('feestdagen, vrije dagen en pauze', () => {
  const h26 = dutchHolidays(2026)
  assert.deepEqual(Object.keys(h26).sort(), ['2026-01-01', '2026-04-06', '2026-04-27', '2026-05-14', '2026-05-25', '2026-12-25', '2026-12-26'])
  // 2025: Koningsdag op zondag -> zaterdag 26 april; lustrumjaar -> Bevrijdingsdag
  const h25 = dutchHolidays(2025)
  assert.equal(h25['2025-04-26'], 'Koningsdag'); assert.equal(h25['2025-05-05'], 'Bevrijdingsdag')
  assert.equal(h25['2025-04-21'], 'Tweede Paasdag'); assert.equal(h25['2025-05-29'], 'Hemelvaartsdag'); assert.equal(h25['2025-06-09'], 'Tweede Pinksterdag')
  // Hemelvaart 2026 (do 14 mei) overslaan
  assert.equal(nl(addBusinessMinutes('2026-05-13T13:00:00Z', 240)), 'vr 15-05 10:30')
  // Extra vrije dag (brugdag vr 15 mei)
  const isOff = makeIsOffDay(['2026-05-15'])
  assert.equal(nl(addBusinessMinutes('2026-05-13T13:00:00Z', 240, isOff)), 'ma 18-05 10:30')
  // Pauze: werkminuten tussen twee momenten
  assert.equal(businessMinutesBetween('2026-12-21T09:00:00Z', '2026-12-21T11:00:00Z'), 120)
  assert.equal(businessMinutesBetween('2026-12-21T15:00:00Z', '2026-12-22T08:30:00Z'), 60 + 60) // ma 16:00-17:00, di 8:30-9:30
  assert.equal(businessMinutesBetween('2026-12-24T15:00:00Z', '2026-12-28T08:00:00Z'), 90) // do 16-17, vr Kerst, weekend, ma 8:30-9:00
  assert.equal(businessMinutesBetween('2026-12-22T10:00:00Z', '2026-12-22T09:00:00Z'), 0)
  // Deadline met pauze schuift op
  assert.equal(nl(new Date(dueDateFor('Kritiek', '2026-12-21T09:00:00Z', { pausedMinutes: 120 }))), 'ma 21-12 16:00')
})
