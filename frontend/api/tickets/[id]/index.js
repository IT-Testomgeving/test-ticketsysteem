import { db } from '../../_lib/db.js'
import { parseId, route, validateTicket } from '../../_lib/http.js'

export default route({
  // Bestaand ticket bewerken
  PATCH: async (req, res) => {
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })

    const { ticket, error: invalid } = validateTicket(req.body)
    if (invalid) return res.status(400).json({ error: invalid })

    const { data, error } = await db().from('tickets').update(ticket).eq('id', id).select('id')
    if (error) throw error
    if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
    res.json({ message: 'Ticket bijgewerkt' })
  },

  // Ticket verwijderen
  DELETE: async (req, res) => {
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig ID' })

    const { data, error } = await db().from('tickets').delete().eq('id', id).select('id')
    if (error) throw error
    if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
    res.json({ message: 'Ticket verwijderd' })
  },
})
