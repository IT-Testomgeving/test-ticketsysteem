import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../../../_lib/supabase.js'
import { requireUser, isStaff } from '../../../../_lib/auth.js'
import { getTicket } from '../../../../_lib/events.js'
import {
  BUCKET, MAX_BYTES, MAX_PER_TICKET, ALLOWED_EXTENSIONS,
  extensionOf, cleanDisplayName, newStoragePath
} from '../../../../_lib/attachments.js'

// POST /api/tickets/:id/attachments { file_name, size }
// Geeft een eenmalige upload-link terug. Na het uploaden bevestigt de browser
// via /api/tickets/:id/attachments/confirm.
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    const body = readBody(req)
    const fileName = cleanDisplayName(body?.file_name)
    const size = Number(body?.size)

    if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })
    if (!fileName) return res.status(400).json({ error: 'Bestandsnaam ontbreekt' })
    if (!ALLOWED_EXTENSIONS.includes(extensionOf(fileName))) {
      return res.status(400).json({ error: `Dit bestandstype is niet toegestaan. Toegestaan: ${ALLOWED_EXTENSIONS.join(', ')}` })
    }
    if (!Number.isFinite(size) || size <= 0 || size > MAX_BYTES) {
      return res.status(400).json({ error: 'Bestand is leeg of groter dan 10 MB' })
    }

    const ticket = await getTicket(id)
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })
    if (!isStaff(user) && ticket.created_by !== user.id) {
      return res.status(403).json({ error: 'Je kunt alleen bijlagen toevoegen aan je eigen meldingen' })
    }

    const { count, error: countError } = await getSupabase()
      .from('ticket_attachments')
      .select('id', { count: 'exact', head: true })
      .eq('ticket_id', id)

    if (countError) return dbError(res, countError)
    if ((count || 0) >= MAX_PER_TICKET) {
      return res.status(400).json({ error: `Maximaal ${MAX_PER_TICKET} bijlagen per ticket` })
    }

    const path = newStoragePath(id, fileName)
    const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUploadUrl(path)
    if (error || !data) {
      console.error('Upload-link maken mislukt:', error?.message)
      return res.status(502).json({ error: 'Uploaden is nu niet mogelijk' })
    }

    return res.status(200).json({ bucket: BUCKET, path, token: data.token, file_name: fileName })
  } catch (err) {
    return dbError(res, err)
  }
}
