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

/** Wikkelt een handler: alleen toegestane methodes, en nette 500 bij databasefouten. */
export function route(handlers) {
  return async (req, res) => {
    const handler = handlers[req.method]
    if (!handler) {
      res.setHeader('Allow', Object.keys(handlers).join(', '))
      return res.status(405).json({ error: 'Methode niet toegestaan' })
    }
    try {
      await handler(req, res)
    } catch (err) {
      console.error(err)
      res.status(500).json({ error: 'Databasefout' })
    }
  }
}
