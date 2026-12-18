import express from 'express'
import { db } from './db.js'
import { STATUSES, parseId, validateTicket } from './validation.js'

// Vercel stuurt het originele pad door (/api/...), dus alle routes houden het /api-voorvoegsel.
const app = express()
const api = express.Router()

app.use(express.json())
app.use('/api', api)

api.get('/health', (req, res) => {
  res.json({ status: 'online', application: 'ICTmyday Ticketsysteem' })
})

// Alle tickets ophalen
api.get('/tickets', async (req, res) => {
  const { data, error } = await db().from('tickets').select('*').order('id', { ascending: false })
  if (error) throw error
  res.json(data)
})

// Ticket aanmaken
api.post('/tickets', async (req, res) => {
  const { ticket, error: invalid } = validateTicket(req.body)
  if (invalid) return res.status(400).json({ error: invalid })

  const { data, error } = await db().from('tickets').insert(ticket).select('id').single()
  if (error) throw error
  res.status(201).json({ id: data.id, message: 'Ticket aangemaakt' })
})

// Bestaand ticket bewerken
api.patch('/tickets/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })

  const { ticket, error: invalid } = validateTicket(req.body)
  if (invalid) return res.status(400).json({ error: invalid })

  const { data, error } = await db().from('tickets').update(ticket).eq('id', id).select('id')
  if (error) throw error
  if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
  res.json({ message: 'Ticket bijgewerkt' })
})

// Ticketstatus aanpassen
api.patch('/tickets/:id/status', async (req, res) => {
  const id = parseId(req.params.id)
  const status = req.body?.status
  if (!id || !STATUSES.includes(status)) return res.status(400).json({ error: 'Ongeldig ID of status' })

  const { data, error } = await db().from('tickets').update({ status }).eq('id', id).select('id')
  if (error) throw error
  if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
  res.json({ message: 'Status bijgewerkt' })
})

// Ticket verwijderen
api.delete('/tickets/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Ongeldig ID' })

  const { data, error } = await db().from('tickets').delete().eq('id', id).select('id')
  if (error) throw error
  if (!data.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
  res.json({ message: 'Ticket verwijderd' })
})

api.use((req, res) => res.status(404).json({ error: 'Niet gevonden' }))

// Express 5 vangt fouten uit async handlers op en stuurt ze hierheen.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Ongeldige JSON' })
  console.error(err)
  res.status(500).json({ error: 'Databasefout' })
})

export default app
