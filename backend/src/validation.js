export const STATUSES = ['Open', 'In behandeling', 'Wacht op klant', 'Opgelost', 'Gesloten']
export const PRIORITIES = ['Laag', 'Normaal', 'Hoog', 'Kritiek']

export function parseId(value) {
  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function validateTicket(body) {
  const { title, description = '', priority = 'Normaal' } = body ?? {}
  if (typeof title !== 'string' || !title.trim() || title.length > 200) return { error: 'Ongeldige titel' }
  if (typeof description !== 'string' || description.length > 5000) return { error: 'Ongeldige omschrijving' }
  if (!PRIORITIES.includes(priority)) return { error: 'Ongeldige prioriteit' }
  return { ticket: { title: title.trim(), description, priority } }
}
