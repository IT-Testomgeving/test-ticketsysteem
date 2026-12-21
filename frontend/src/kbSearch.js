// Zoeken en suggesties voor de kennisbank (los van de weergave, zodat het te testen is).

const STOP = new Set(['de', 'het', 'een', 'en', 'of', 'van', 'in', 'op', 'te', 'is', 'niet', 'met', 'voor', 'bij', 'aan', 'kan', 'werkt', 'geen', 'wat', 'hoe', 'naar', 'door', 'na', 'om'])

export function words(text) {
  return String(text || '').toLowerCase().split(/[^a-z0-9à-ÿ]+/).filter(w => w.length > 2 && !STOP.has(w))
}

// Artikelen die bij een ticket passen: overlap in woorden (titel telt zwaarder) + zelfde categorie.
export function suggestArticles(articles, ticket, limit = 3) {
  const ticketWords = new Set([...words(ticket.title), ...words(ticket.description)])
  if (!ticketWords.size && !ticket.category) return []
  return articles
    .map(a => {
      let score = 0
      for (const w of words(a.title)) if (ticketWords.has(w)) score += 3
      for (const w of words(a.tags)) if (ticketWords.has(w)) score += 2
      for (const w of new Set(words(a.body))) if (ticketWords.has(w)) score += 0.5
      if (score > 0 && ticket.category && a.category === ticket.category) score += 1
      return { article: a, score }
    })
    .filter(x => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(x => x.article)
}

export function searchArticles(articles, term, category = '') {
  const t = term.trim().toLowerCase()
  return articles.filter(a =>
    (!category || a.category === category) &&
    (!t || `${a.title} ${a.tags || ''} ${a.body}`.toLowerCase().includes(t)))
}
