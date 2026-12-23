import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from './supabase.js'
import { requireUser } from './auth.js'

// Routes voor gegevens per klant: GET/POST /api/clients/:id/<naam>.
export function clientCollection({ table, parse, normalize, order, conflict, afterCreate, stampUser }) {
  return async function handler(req, res) {
    if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
    try {
      const user = await requireUser(req, res)
      if (!user) return
      const clientId = parseId(req.query.id)
      if (!clientId) return res.status(400).json({ error: 'Ongeldige klant' })
      const supabase = getSupabase()

      if (req.method === 'GET') {
        const { data, error } = await supabase.from(table).select('*').eq('client_id', clientId).order(order, { ascending: true })
        if (error) return dbError(res, error)
        return res.status(200).json(data.map(normalize))
      }

      const { data: client } = await supabase.from('clients').select('id').eq('id', clientId).maybeSingle()
      if (!client) return res.status(404).json({ error: 'Klant niet gevonden' })
      const parsed = parse(readBody(req))
      if (parsed.error) return res.status(400).json({ error: parsed.error })
      if (conflict) {
        const message = await conflict(parsed.value)
        if (message) return res.status(409).json({ error: message })
      }
      const { data, error } = await supabase.from(table).insert({ ...parsed.value, client_id: clientId, ...(stampUser ? { updated_by: user.id } : {}) }).select('*').single()
      if (error) return dbError(res, error)
      const row = afterCreate ? await afterCreate(data) : data
      return res.status(201).json(normalize(row))
    } catch (err) {
      return dbError(res, err)
    }
  }
}

// PATCH/DELETE /api/<naam>/:id
export function itemRoute({ table, parse, normalize, conflict, notFound, stampUser }) {
  return async function handler(req, res) {
    if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
    try {
      const user = await requireUser(req, res)
      if (!user) return
      const id = parseId(req.query.id)
      if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
      const supabase = getSupabase()

      if (req.method === 'DELETE') {
        const { data, error } = await supabase.from(table).delete().eq('id', id).select('id')
        if (error) return dbError(res, error)
        if (!data.length) return res.status(404).json({ error: notFound })
        return res.status(200).json({ message: 'Verwijderd' })
      }

      const parsed = parse(readBody(req), { partial: true })
      if (parsed.error) return res.status(400).json({ error: parsed.error })
      if (conflict) {
        const message = await conflict(parsed.value, id)
        if (message) return res.status(409).json({ error: message })
      }
      const { data, error } = await supabase.from(table).update({ ...parsed.value, updated_at: new Date().toISOString(), ...(stampUser ? { updated_by: user.id } : {}) }).eq('id', id).select('*')
      if (error) return dbError(res, error)
      if (!data.length) return res.status(404).json({ error: notFound })
      return res.status(200).json(normalize(data[0]))
    } catch (err) {
      return dbError(res, err)
    }
  }
}
