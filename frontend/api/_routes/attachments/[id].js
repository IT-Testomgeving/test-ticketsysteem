import { getSupabase, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { logEvents } from '../../_lib/events.js'
import { BUCKET, canDeleteAttachment, removeStoredObjects } from '../../_lib/attachments.js'

// GET    /api/attachments/:id -> tijdelijke downloadlink (1 minuut geldig)
// DELETE /api/attachments/:id -> bijlage verwijderen
export default async function handler(req, res) {
  if (!['GET', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['GET', 'DELETE'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige bijlage' })

    const supabase = getSupabase()
    const { data: attachment, error } = await supabase
      .from('ticket_attachments')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error) return dbError(res, error)
    if (!attachment) return res.status(404).json({ error: 'Bijlage niet gevonden' })

    if (req.method === 'GET') {
      const { data, error: urlError } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(attachment.storage_path, 60, { download: attachment.file_name })

      if (urlError || !data?.signedUrl) {
        console.error('Downloadlink maken mislukt:', urlError?.message)
        return res.status(502).json({ error: 'Downloaden is nu niet mogelijk' })
      }

      res.setHeader('Cache-Control', 'no-store')
      return res.status(200).json({ url: data.signedUrl, file_name: attachment.file_name })
    }

    if (!canDeleteAttachment(user, attachment)) {
      return res.status(403).json({ error: 'Je kunt alleen je eigen bijlagen verwijderen' })
    }

    const { error: deleteError } = await supabase.from('ticket_attachments').delete().eq('id', id)
    if (deleteError) return dbError(res, deleteError)

    await removeStoredObjects([attachment.storage_path])
    await logEvents(attachment.ticket_id, user.id, [
      { type: 'attachment_removed', old_value: attachment.file_name, new_value: null }
    ])

    return res.status(200).json({ message: 'Bijlage verwijderd' })
  } catch (err) {
    return dbError(res, err)
  }
}
