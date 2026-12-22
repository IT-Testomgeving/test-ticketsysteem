// Zoeken in alles (Ctrl+K): tickets, klanten, apparaten, kennisbank en pagina's.
const norm = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')

// Score: hoger = beter. 0 = geen treffer. Alle woorden moeten voorkomen.
export function score(query, fields) {
  const words = norm(query).split(/\s+/).filter(Boolean)
  if (!words.length) return 0
  const [first, ...rest] = fields.map(norm)
  const all = [first, ...rest].join(' ')
  let total = 0
  for (const w of words) {
    if (!all.includes(w)) return 0
    total += first.startsWith(w) ? 4 : first.includes(` ${w}`) ? 3 : first.includes(w) ? 2 : 1
  }
  return total
}

export function searchAll(query, { tickets = [], clients = [], assets = [], articles = [], pages = [] }, limit = 8) {
  const q = query.trim()
  if (!q) return pages.slice(0, limit).map(p => ({ kind: 'pagina', id: p.id, label: p.label, hint: 'Ga naar' }))
  const results = []

  // "#12" of "12" -> ticket 12 bovenaan
  const num = /^#?(\d+)$/.exec(q)
  if (num) {
    const t = tickets.find(x => x.id === Number(num[1]))
    if (t) results.push({ kind: 'ticket', id: t.id, label: `#${t.id} ${t.title}`, hint: t.status, score: 100 })
  }
  for (const t of tickets) {
    if (num && t.id === Number(num[1])) continue
    const s = score(q, [t.title, `#${t.id}`, t.description, t.category])
    if (s) results.push({ kind: 'ticket', id: t.id, label: `#${t.id} ${t.title}`, hint: t.status, score: s + (['Opgelost', 'Gesloten'].includes(t.status) ? 0 : 0.5) })
  }
  for (const c of clients) {
    const s = score(q, [c.name, c.client_number, c.email, c.phone, ...(c.contacts || []).map(x => `${x.name} ${x.email || ''} ${x.phone || ''}`)])
    if (s) results.push({ kind: 'klant', id: c.id, label: c.name, hint: c.client_number ? `#${c.client_number}` : 'Klant', score: s + 1 })
  }
  for (const a of assets) {
    const s = score(q, [a.brand_model, a.asset_tag, a.serial_number, a.type, a.location])
    if (s) results.push({ kind: 'apparaat', id: a.id, client_id: a.client_id, label: `${a.type} ${a.brand_model}`, hint: a.asset_tag || a.serial_number || 'Apparaat', score: s })
  }
  for (const k of articles) {
    const s = score(q, [k.title, k.tags, k.category, k.body])
    if (s) results.push({ kind: 'artikel', id: k.id, label: k.title, hint: 'Kennisbank', score: s })
  }
  for (const p of pages) {
    const s = score(q, [p.label, ...(p.keywords || [])])
    if (s) results.push({ kind: 'pagina', id: p.id, label: p.label, hint: 'Ga naar', score: s + 0.25 })
  }
  return results.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit)
}

// True als de toets in een invoerveld wordt getypt (dan geen sneltoetsen).
export function isTyping(e) {
  const el = e.target
  if (!el || !el.tagName) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}
