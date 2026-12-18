import { db } from '../_lib/db.js'
import { route, validateTicket } from '../_lib/http.js'

export default route({
  // Alle tickets ophalen
  GET: async (req, res) => {
    const { data, error } = await db().from('tickets').select('*').order('id', { ascending: false })
    if (error) throw error
    res.json(data)
  },

  // Ticket aanmaken
  POST: async (req, res) => {
    const { ticket, error: invalid } = validateTicket(req.body)
    if (invalid) return res.status(400).json({ error: invalid })

    const { data, error } = await db().from('tickets').insert(ticket).select('id').single()
    if (error) throw error
    res.status(201).json({ id: data.id, message: 'Ticket aangemaakt' })
  },
})
