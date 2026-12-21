import { test } from 'node:test'
import assert from 'node:assert/strict'
const { filterTickets, ticketsToCsv, activeFilterCount, EMPTY_FILTERS } = await import(process.cwd() + '/src/ticketFilters.js')

const ME = 'me', YOU = 'you'
const now = Date.parse('2026-12-21T12:00:00Z')
const T = [
  { id: 1, title: 'Printer', description: 'vast', status: 'Open', priority: 'Laag', category: 'Printer', assigned_to: ME, created_by: YOU, created_at: '2026-12-01T10:00:00Z', due_at: '2026-12-20T10:00:00Z', updated_at: '2026-12-21T10:00:00Z' },
  { id: 2, title: 'VPN', description: '', status: 'In behandeling', priority: 'Kritiek', category: 'Netwerk', assigned_to: YOU, created_by: ME, created_at: '2026-12-02T10:00:00Z', due_at: '2026-12-22T10:00:00Z', updated_at: '2026-12-02T10:00:00Z' },
  { id: 3, title: 'Muis', description: '=SUM(A1)', status: 'Opgelost', priority: 'Hoog', category: null, assigned_to: null, created_by: ME, created_at: '2026-12-03T10:00:00Z', due_at: '2026-12-04T10:00:00Z', updated_at: '2026-12-05T10:00:00Z' },
  { id: 4, title: 'Wachtwoord "reset"; snel', description: 'regel1\nregel2', status: 'Open', priority: 'Normaal', category: 'Account & toegang', assigned_to: null, created_by: YOU, created_at: '2026-12-04T10:00:00Z', due_at: null, updated_at: null }
]
const ids = (opts) => filterTickets(T, opts, { userId: ME, now }).map(t => t.id)

test('filteren en sorteren', () => {
  assert.deepEqual(ids({}), [4, 3, 2, 1])
  assert.deepEqual(ids({ sort: 'oudste' }), [1, 2, 3, 4])
  assert.deepEqual(ids({ sort: 'prioriteit' }), [2, 3, 4, 1])
  assert.deepEqual(ids({ sort: 'deadline' }), [1, 2, 4, 3])
  assert.deepEqual(ids({ sort: 'gewijzigd' }), [1, 3, 4, 2])
  assert.deepEqual(ids({ status: 'Open' }), [4, 1])
  assert.deepEqual(ids({ status: 'Te laat' }), [1])
  assert.deepEqual(ids({ search: 'vpn' }), [2])
  assert.deepEqual(ids({ search: '#3' }), [3])
  assert.deepEqual(ids({ search: 'netwerk' }), [2])
  assert.deepEqual(ids({ filters: { ...EMPTY_FILTERS, view: 'mij' } }), [1])
  assert.deepEqual(ids({ filters: { ...EMPTY_FILTERS, view: 'niemand' } }), [4, 3])
  assert.deepEqual(ids({ filters: { ...EMPTY_FILTERS, view: 'aangemaakt' } }), [3, 2])
  assert.deepEqual(ids({ filters: { ...EMPTY_FILTERS, priority: 'Kritiek' } }), [2])
  assert.deepEqual(ids({ filters: { ...EMPTY_FILTERS, category: '__geen__' } }), [3])
  assert.deepEqual(ids({ filters: { ...EMPTY_FILTERS, category: 'Printer' } }), [1])
  assert.deepEqual(ids({ filters: { ...EMPTY_FILTERS, assignee: YOU } }), [2])
  assert.deepEqual(ids({ status: 'Open', filters: { ...EMPTY_FILTERS, view: 'niemand' } }), [4])
  assert.equal(activeFilterCount(EMPTY_FILTERS), 0)
  assert.equal(activeFilterCount({ view: 'mij', priority: 'Hoog', category: '', assignee: 'x' }), 3)
})

test('csv-export', () => {
  const csv = ticketsToCsv(T, id => ({ me: 'Ik', you: 'Jij' })[id])
  assert.ok(csv.startsWith('\uFEFFNummer;Titel;'))
  const lines = csv.slice(1).split('\r\n')
  assert.equal(lines[0].split(';').length, 14)
  assert.ok(lines[3].includes(";'=SUM(A1);"), 'formule onschadelijk')
  assert.ok(csv.includes('"Wachtwoord ""reset""; snel"'), 'quotes en puntkomma')
  assert.ok(csv.includes('"regel1\nregel2"'), 'meerdere regels')
  assert.ok(lines[1].includes(';Ik;') && lines[1].includes(';Jij;'))
})
