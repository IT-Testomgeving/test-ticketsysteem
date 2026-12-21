import { getSupabase } from './supabase.js'

// Controleert een categorie uit een verzoek. undefined = niet meegestuurd,
// null/'' = geen categorie. Geeft { ok, value } terug.
export async function checkCategory(value) {
  if (value === undefined) return { ok: true, value: undefined }
  if (value === null || value === '') return { ok: true, value: null }
  if (typeof value !== 'string') return { ok: false }

  const { data, error } = await getSupabase()
    .from('categories')
    .select('name')
    .eq('name', value)
    .eq('active', true)
    .maybeSingle()

  if (error) throw error
  return data ? { ok: true, value: data.name } : { ok: false }
}
