import express from 'express'
import { query } from './db.js'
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
  res.json(await query('select * from tickets order by id desc'))
})

// Ticket aanmaken
api.post('/tickets', async (req, res) => {
  const { ticket, error: invalid } = validateTicket(req.body)
  if (invalid) return res.status(400).json({ error: invalid })

  const [row] = await query(
    'insert into tickets (title, description, priority) values ($1, $2, $3) returning id',
    [ticket.title, ticket.description, ticket.priority],
  )
  res.status(201).json({ id: row.id, message: 'Ticket aangemaakt' })
})

// Bestaand ticket bewerken
api.patch('/tickets/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })

  const { ticket, error: invalid } = validateTicket(req.body)
  if (invalid) return res.status(400).json({ error: invalid })

  const rows = await query(
    'update tickets set title = $1, description = $2, priority = $3 where id = $4 returning id',
    [ticket.title, ticket.description, ticket.priority, id],
  )
  if (!rows.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
  res.json({ message: 'Ticket bijgewerkt' })
})

// Ticketstatus aanpassen
api.patch('/tickets/:id/status', async (req, res) => {
  const id = parseId(req.params.id)
  const status = req.body?.status
  if (!id || !STATUSES.includes(status)) return res.status(400).json({ error: 'Ongeldig ID of status' })

  const rows = await query('update tickets set status = $1 where id = $2 returning id', [status, id])
  if (!rows.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
  res.json({ message: 'Status bijgewerkt' })
})

// Ticket verwijderen
api.delete('/tickets/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Ongeldig ID' })

  const rows = await query('delete from tickets where id = $1 returning id', [id])
  if (!rows.length) return res.status(404).json({ error: 'Ticket niet gevonden' })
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
