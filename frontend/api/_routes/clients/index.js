import { getSupabase, readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseClient } from '../../_lib/clients.js'
import { fetchContracts } from '../../_lib/contracts.js'
import { bundleSummaries } from '../../_lib/bundles.js'

// GET  /api/clients -> alle klanten met hun contactpersonen
// POST /api/clients -> klant toevoegen
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const [clients, contacts] = await Promise.all([
        supabase.from('clients').select('*').order('name', { ascending: true }),
        supabase.from('client_contacts').select('*').order('name', { ascending: true })
      ])
      if (clients.error) return dbError(res, clients.error)
      if (contacts.error) return dbError(res, contacts.error)

      const byClient = new Map()
      for (const c of contacts.data) {
        if (!byClient.has(c.client_id)) byClient.set(c.client_id, [])
        byClient.get(c.client_id).push(c)
      }
      const [{ contracts }, bundles] = await Promise.all([fetchContracts(), bundleSummaries()])
      const contractsByClient = new Map()
      for (const c of contracts) {
        if (!contractsByClient.has(c.client_id)) contractsByClient.set(c.client_id, [])
        contractsByClient.get(c.client_id).push(c)
      }
      return res.status(200).json(clients.data.map(c => ({
        ...c,
        contacts: byClient.get(c.id) || [],
        contracts: (contractsByClient.get(c.id) || []).sort((a, b) => (a.start_date < b.start_date ? 1 : -1)),
        bundle: bundles.get(c.id) || null
      })))
    }

    const parsed = parseClient(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const { data: clash } = await supabase.from('clients').select('id, name')
    if ((clash || []).some(c => c.name.toLowerCase() === parsed.value.name.toLowerCase())) {
      return res.status(409).json({ error: 'Er bestaat al een klant met deze naam' })
    }
    if (parsed.value.client_number) {
      const { data: num } = await supabase.from('clients').select('id').eq('client_number', parsed.value.client_number).maybeSingle()
      if (num) return res.status(409).json({ error: 'Dit klantnummer is al in gebruik' })
    }

    const { data, error } = await supabase.from('clients').insert(parsed.value).select('*').single()
    if (error) return dbError(res, error)
    return res.status(201).json({ ...data, contacts: [], contracts: [], bundle: null })
  } catch (err) {
    return dbError(res, err)
  }
}
