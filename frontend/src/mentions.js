// Hulp voor @vermeldingen in notities.

// Zoekt "@woord" direct vóór de cursor. Geeft { start, query } of null.
export function mentionQuery(text, caret) {
  const before = text.slice(0, caret)
  const m = /(^|[\s(])@([\p{L}.\- ]{0,30})$/u.exec(before)
  if (!m) return null
  const query = m[2]
  if (query.includes('  ') || /\s$/.test(query) && query.trim().split(' ').length > 2) return null
  return { start: before.length - query.length - 1, query }
}

export function mentionCandidates(query, users) {
  const q = query.trim().toLowerCase()
  return users
    .filter(u => u.active !== false && u.role !== 'medewerker' && u.full_name)
    .filter(u => !q || u.full_name.toLowerCase().startsWith(q) || u.full_name.toLowerCase().split(' ').some(p => p.startsWith(q)))
    .slice(0, 5)
}

// Tekst met @Naam van collega's als aparte stukjes, om ze vet te tonen.
export function splitMentions(text, users) {
  const names = users.map(u => u.full_name).filter(Boolean).sort((a, b) => b.length - a.length)
  if (!names.length || !text.includes('@')) return [text]
  const re = new RegExp(`@(${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\d])`, 'giu')
  const parts = []
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push({ mention: m[0] })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}
