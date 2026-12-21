import { requireUser } from '../_lib/auth.js'
import { getSupabase, readBody, dbError, methodNotAllowed } from '../_lib/supabase.js'
import { effectivePrefs, NOTIFY_KINDS } from '../_lib/notify.js'

// GET   /api/me                 -> profiel van de ingelogde gebruiker + meldingsvoorkeuren
// PATCH /api/me { notify: {...} } -> eigen meldingsvoorkeuren opslaan
export default async function handler(req, res) {
  if (!['GET', 'PATCH'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PATCH'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    if (req.method === 'PATCH') {
      const input = readBody(req)?.notify
      if (!input || typeof input !== 'object') return res.status(400).json({ error: 'Ongeldige voorkeuren' })

      const notify = {}
      for (const key of Object.keys(NOTIFY_KINDS)) {
        if (key in input) {
          if (typeof input[key] !== 'boolean') return res.status(400).json({ error: 'Ongeldige voorkeuren' })
          notify[key] = input[key]
        }
      }

      const merged = { ...(user.notify || {}), ...notify }
      const { error } = await getSupabase().from('profiles').update({ notify: merged }).eq('id', user.id)
      if (error) return dbError(res, error)
      user.notify = merged
    }

    const { notify, ...profile } = user
    void notify
    return res.status(200).json({ ...profile, notify: effectivePrefs(user) })
  } catch (err) {
    return dbError(res, err)
  }
}
