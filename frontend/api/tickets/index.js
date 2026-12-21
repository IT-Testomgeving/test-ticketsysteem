import { getSupabase, readBody, methodNotAllowed, dbError, PRIORITIES } from '../_lib/supabase.js'

// GET  /api/tickets  -> alle tickets ophalen
// POST /api/tickets  -> ticket aanmaken
export default async function handler(req, res) {
  try {
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .order('id', { ascending: false })

      if (error) return dbError(res, error)
      return res.status(200).json(data)
    }

    if (req.method === 'POST') {
      const body = readBody(req)
      if (!body) return res.status(400).json({ error: 'Ongeldige JSON' })

      const { title, description, priority } = body

      if (typeof title !== 'string' || !title.trim() || title.length > 200) {
        return res.status(400).json({ error: 'Titel is verplicht' })
      }

      const { data, error } = await supabase
        .from('tickets')
        .insert({
          title: title.trim(),
          description: typeof description === 'string' ? description.slice(0, 5000) : '',
          priority: PRIORITIES.includes(priority) ? priority : 'Normaal'
        })
        .select('id')
        .single()

      if (error) return dbError(res, error)
      return res.status(201).json({ id: data.id, message: 'Ticket aangemaakt' })
    }

    return methodNotAllowed(res, ['GET', 'POST'])
  } catch (err) {
    return dbError(res, err)
  }
}
