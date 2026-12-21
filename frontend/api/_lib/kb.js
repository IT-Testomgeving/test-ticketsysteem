import { checkCategory } from './categories.js'

export async function parseArticle(body, { partial = false } = {}) {
  const b = body || {}
  const out = {}
  if (!partial || 'title' in b) {
    const title = typeof b.title === 'string' ? b.title.trim() : ''
    if (!title || title.length > 200) return { error: 'Titel is verplicht (max. 200 tekens)' }
    out.title = title
  }
  if (!partial || 'body' in b) {
    if (typeof b.body !== 'string' || b.body.length > 20000) return { error: 'Tekst is ongeldig of te lang (max. 20.000 tekens)' }
    out.body = b.body
  }
  if ('tags' in b) {
    if (b.tags !== null && typeof b.tags !== 'string') return { error: 'Ongeldige trefwoorden' }
    const tags = (b.tags || '').split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
    const joined = [...new Set(tags)].join(', ')
    if (joined.length > 200) return { error: 'Te veel trefwoorden' }
    out.tags = joined || null
  }
  if ('category' in b) {
    const category = await checkCategory(b.category)
    if (!category.ok) return { error: 'Onbekende categorie' }
    out.category = category.value ?? null
  }
  return { value: out }
}
