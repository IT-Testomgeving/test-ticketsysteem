import { getSupabase } from './supabase.js'

export function siteUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '')
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host
  return `https://${host}`
}

// Stuurt (opnieuw) een uitnodigingsmail. De collega kiest via de link zelf een wachtwoord.
export async function sendInvite(req, email, fullName) {
  return getSupabase().auth.admin.inviteUserByEmail(email, {
    redirectTo: siteUrl(req),
    data: { full_name: fullName }
  })
}

// Inloggegevens uit Supabase Auth (alleen voor beheerders getoond).
export async function authInfoById() {
  const { data, error } = await getSupabase().auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (error) throw error

  return new Map(
    (data?.users || []).map(u => [
      u.id,
      { last_sign_in_at: u.last_sign_in_at || null, invited_at: u.invited_at || null }
    ])
  )
}
