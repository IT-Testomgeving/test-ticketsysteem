import { test } from 'node:test'
import assert from 'node:assert/strict'
const { searchAll, score, isTyping } = await import(process.cwd() + '/src/search.js')

test('overal zoeken', () => {
  const data = {
    tickets: [
      { id: 1, title: 'Printer doet het niet', status: 'Open', description: 'HP kantoor' },
      { id: 12, title: 'Wifi', status: 'Gesloten', description: 'printer ook' }
    ],
    clients: [{ id: 5, name: 'Café De Hoek', client_number: 'K-9', contacts: [{ name: 'Jan Smit', phone: '0612' }] }],
    assets: [{ id: 3, client_id: 5, type: 'Laptop', brand_model: 'Dell Latitude', asset_tag: 'DH-01', serial_number: 'SN123' }],
    articles: [{ id: 7, title: 'Printer resetten', tags: 'hp', body: '' }],
    pages: [{ id: 'klanten', label: 'Klanten' }, { id: 'uren', label: 'Uren' }]
  }
  // Lege zoekopdracht: pagina's
  assert.deepEqual(searchAll('', data).map(r => r.id), ['klanten', 'uren'])
  // Titel begint met het woord: hoger dan alleen in de omschrijving
  const printer = searchAll('printer', data)
  assert.deepEqual(printer.map(r => `${r.kind}:${r.id}`), ['ticket:1', 'artikel:7', 'ticket:12'])
  // Ticketnummer
  assert.equal(searchAll('#12', data)[0].id, 12)
  assert.equal(searchAll('12', data)[0].kind, 'ticket')
  // Accenten, contactpersoon, apparaat, alle woorden moeten passen
  assert.equal(searchAll('cafe', data)[0].kind, 'klant')
  assert.equal(searchAll('jan smit', data)[0].id, 5)
  assert.equal(searchAll('dh-01', data)[0].kind, 'apparaat')
  assert.equal(searchAll('printer wifi', data).length, 1)
  assert.equal(score('xyz', ['abc']), 0)
  assert.equal(searchAll('kla', data)[0].id, 'klanten')

  assert.equal(isTyping({ target: { tagName: 'INPUT' } }), true)
  assert.equal(isTyping({ target: { tagName: 'DIV', isContentEditable: true } }), true)
  assert.equal(isTyping({ target: { tagName: 'BODY' } }), false)
})
