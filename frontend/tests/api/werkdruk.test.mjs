import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createMockSupabase, call, ICT, ADMIN } from '../helpers/mocksb.mjs'

const sb = createMockSupabase()
mock.module('@supabase/supabase-js', { namedExports: { createClient: () => sb.client } })
process.env.SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.REALTIME_DISABLED = '1'
const router = (await import(process.cwd() + '/api/router.js')).default
const { mondayOf, parseAbsence, addDays } = await import(process.cwd() + '/api/_lib/workload.js')
const { todayNL } = await import(process.cwd() + '/api/_lib/recurring.js')
const api = (method, path, token = 'tok-ict', body, query = {}) => call(router, method, { token, query: { __path: path, ...query }, body })

test('datums en invoer', () => {
  assert.equal(mondayOf('2026-12-23'), '2026-12-21')
  assert.equal(mondayOf('2026-12-21'), '2026-12-21')
  assert.equal(mondayOf('2027-01-03'), '2026-12-28')
  assert.match(parseAbsence({ start_date: '2027-01-05', end_date: '2027-01-01', kind: 'Vakantie' }).error, /vóór/)
  assert.match(parseAbsence({ start_date: '2027-01-01', end_date: '2027-01-01', kind: 'Feest' }).error, /soort/)
  assert.match(parseAbsence({ start_date: '2027-01-01', end_date: '2028-06-01', kind: 'Vrij' }).error, /jaar/)
  assert.equal(parseAbsence({ start_date: '2027-01-01', end_date: '2027-01-01', kind: 'Ziek', note: ' griep ' }).value.note, 'griep')
})

test('afwezigheid: eigen invullen, beheerder voor anderen', async () => {
  const today = todayNL()
  let r = await api('POST', 'absences', 'tok-ict', { start_date: today, end_date: addDays(today, 2), kind: 'Vakantie' })
  assert.equal(r.code, 201)
  assert.equal(r.body.user_id, ICT)
  const id = r.body.id
  r = await api('POST', 'absences', 'tok-ict', { start_date: today, end_date: today, kind: 'Ziek', user_id: ADMIN })
  assert.equal(r.code, 403)
  r = await api('POST', 'absences', 'tok-admin', { start_date: today, end_date: today, kind: 'Cursus', user_id: ICT })
  assert.equal(r.code, 201)
  const adminMade = r.body.id
  r = await api('POST', 'absences', 'tok-admin', { start_date: addDays(today, 20), end_date: addDays(today, 21), kind: 'Vrij' })
  const adminOwn = r.body.id
  r = await api('PATCH', `absences/${adminOwn}`, 'tok-ict', { note: 'x' })
  assert.equal(r.code, 403)
  r = await api('PATCH', `absences/${id}`, 'tok-ict', { end_date: addDays(today, -1) })
  assert.equal(r.code, 400)
  r = await api('PATCH', `absences/${id}`, 'tok-ict', { note: 'Skiën' })
  assert.equal(r.body.note, 'Skiën')
  r = await api('GET', 'absences', 'tok-ict', null, { from: today, to: addDays(today, 5) })
  assert.deepEqual(r.body.map(a => a.id).sort(), [id, adminMade].sort())
  r = await api('DELETE', `absences/${adminMade}`, 'tok-admin')
  assert.equal(r.code, 200)
  r = await api('GET', 'absences', 'tok-mw')
  assert.equal(r.code, 403)
})

test('werkdruk per collega', async () => {
  const today = todayNL()
  const monday = mondayOf(today)
  const past = new Date(Date.now() - 3600e3).toISOString()
  sb.db.tickets.push(
    { id: 1, status: 'Open', priority: 'Kritiek', assigned_to: ICT, due_at: past, sla_paused_at: null },
    { id: 2, status: 'In behandeling', priority: 'Normaal', assigned_to: ICT, due_at: null },
    { id: 3, status: 'Gesloten', priority: 'Hoog', assigned_to: ICT, due_at: past },
    { id: 4, status: 'Open', priority: 'Normaal', assigned_to: null }
  )
  sb.db.time_entries = [
    { id: 1, user_id: ICT, work_date: monday, minutes: 120, billable: true },
    { id: 2, user_id: ICT, work_date: addDays(monday, 1), minutes: 30, billable: true },
    { id: 3, user_id: ICT, work_date: addDays(monday, -3), minutes: 60, billable: true },
    { id: 4, user_id: ADMIN, work_date: addDays(monday, -14), minutes: 60, billable: true }
  ]
  const r = await api('GET', 'workload')
  assert.equal(r.code, 200)
  assert.equal(r.body.week.from, monday)
  assert.equal(r.body.unassigned, 1)
  const piet = r.body.people.find(p => p.id === ICT)
  assert.equal(piet.open, 2)
  assert.equal(piet.critical, 1)
  assert.equal(piet.overdue, 1)
  assert.equal(piet.minutes_per_day[0], 120)
  assert.equal(piet.minutes_week, 150)
  assert.equal(piet.minutes_last_week, 60)
  assert.ok(piet.absent_today)
  assert.ok(piet.absent_days.includes(today))
  assert.ok(!r.body.people.some(p => p.id === '44444444-4444-4444-4444-444444444444'))
  const thijn = r.body.people.find(p => p.id === ADMIN)
  assert.equal(thijn.minutes_last_week, 0)
})
