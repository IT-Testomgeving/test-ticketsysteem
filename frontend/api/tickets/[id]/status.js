import { db } from '../../_lib/db.js'
import { STATUSES, parseId, route } from '../../_lib/http.js'

export default route({
  // Ticketstatus aanpassen
  PATCH: async (req, res) => {
    const id = parseId(req.query.id)
    const status = req.body?.status
    if (!id || !STATUSES.includes(status)) return res.status(400).json({ error: 'Ongeldig ID of status' })

    const { data, error } = await db().from('tickets').update({ status }).eq('id', id).select('id')
    if (error) throw error
    if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
    res.json({ message: 'Status bijgewerkt' })
  },
})
