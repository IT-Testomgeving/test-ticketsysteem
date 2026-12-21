import { test } from 'node:test'
import assert from 'node:assert/strict'
const { computeStats, weekStart, formatHours } = await import(process.cwd() + '/src/stats.js')

process.env.TZ = 'Europe/Amsterdam'
const now = Date.parse('2026-12-21T12:00:00Z') // maandag
const T = [
  { id: 1, status: 'Open', priority: 'Hoog', category: 'Printer', assigned_to: 'a', created_at: '2026-12-21T09:00:00Z', due_at: '2026-12-21T10:00:00Z' },
  { id: 2, status: 'Opgelost', priority: 'Laag', category: 'Netwerk', assigned_to: 'a', created_at: '2026-12-14T09:00:00Z', resolved_at: '2026-12-14T13:00:00Z', due_at: '2026-12-15T09:00:00Z' },
  { id: 3, status: 'Gesloten', priority: 'Kritiek', category: null, assigned_to: null, created_at: '2026-12-10T09:00:00Z', resolved_at: '2026-12-12T09:00:00Z', due_at: '2026-12-10T13:00:00Z' },
  { id: 4, status: 'In behandeling', priority: 'Normaal', category: 'Printer', assigned_to: null, created_at: '2026-08-01T09:00:00Z', due_at: null },
  { id: 5, status: 'Opgelost', priority: 'Normaal', category: null, created_at: '2026-01-01T09:00:00Z', resolved_at: '2026-01-02T09:00:00Z' }
]

test('statistieken', () => {
  const s = computeStats(T, { days: 30, now, nameOf: id => ({ a: 'Piet' })[id], categories: [{ name: 'Printer' }, { name: 'Netwerk' }] })
  assert.deepEqual(s.totals, { open: 2, overdue: 1, created: 3, resolved: 2, medianHours: 26, slaScore: 50, slaCount: 2 })
  assert.equal(s.weeks.at(-1).start.getDay(), 1)
  assert.deepEqual(s.weeks.at(-1), { start: weekStart(now), created: 1, resolved: 0 })
  assert.equal(s.weeks.reduce((a, w) => a + w.created, 0), 3)
  assert.equal(s.weeks.reduce((a, w) => a + w.resolved, 0), 2)
  assert.deepEqual(s.byCategory, [{ label: 'Printer', value: 2 }])
  assert.deepEqual(s.byAssignee.map(r => [r.label, r.value]).sort(), [['Niet toegewezen', 1], ['Piet', 1]])
  assert.deepEqual(s.byPriority.map(r => r.value), [0, 1, 1, 0])
  assert.equal(s.byStatus.find(r => r.label === 'Opgelost').value, 2)
  const year = computeStats(T, { days: 365, now })
  assert.equal(year.totals.resolved, 3)
  assert.ok(year.weeks.length >= 52 && year.weeks.length <= 54)
  assert.equal(formatHours(null), '–'); assert.equal(formatHours(0.25), '15 min')
  assert.equal(formatHours(26), '26 uur'); assert.equal(formatHours(72), '3 dagen'); assert.equal(formatHours(1.5), '1,5 uur')
})
