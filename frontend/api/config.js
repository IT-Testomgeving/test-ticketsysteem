// Openbare instellingen voor de inlogpagina. De anon/publishable-sleutel is bedoeld
// om openbaar te zijn; de tabellen zijn afgeschermd met Row Level Security.
export default function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(500).json({ error: 'Supabase is niet ingesteld' })
  }

  res.setHeader('Cache-Control', 'no-store')
  return res.status(200).json({ auth: true, supabaseUrl, supabaseAnonKey })
}
