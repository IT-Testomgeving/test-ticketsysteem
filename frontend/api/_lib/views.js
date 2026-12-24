import { STATUSES, PRIORITIES } from './supabase.js'

const SORTS = ['nieuwste', 'oudste', 'prioriteit', 'deadline', 'gewijzigd']
const VIEWS = ['alle', 'mij', 'niemand', 'aangemaakt']

// Alleen bekende filtervelden bewaren (geen willekeurige JSON).
export function parseConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { error: 'Ongeldige weergave' }
  const out = {}
  const status = value.status ?? 'Alle'
  if (status !== 'Alle' && status !== 'Te laat' && !STATUSES.includes(status)) return { error: 'Ongeldige status' }
  out.status = status
  const search = typeof value.search === 'string' ? value.search.slice(0, 200) : ''
  out.search = search
  const sort = value.sort ?? 'nieuwste'
  if (!SORTS.includes(sort)) return { error: 'Ongeldige sortering' }
  out.sort = sort
  const f = value.filters && typeof value.filters === 'object' ? value.filters : {}
  const view = f.view ?? 'alle'
  if (!VIEWS.includes(view)) return { error: 'Ongeldige weergave' }
  if (f.priority && !PRIORITIES.includes(f.priority)) return { error: 'Ongeldige prioriteit' }
  const str = (v, max = 100) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '')
  out.filters = { view, priority: f.priority || '', category: str(f.category), assignee: str(f.assignee), client: str(f.client), label: str(f.label, 30) }
  if (value.layout !== undefined) {
    if (!['lijst', 'bord'].includes(value.layout)) return { error: 'Ongeldige indeling' }
    out.layout = value.layout
  }
  return { value: out }
}

export function parseName(value) {
  const name = typeof value === 'string' ? value.trim() : ''
  if (!name || name.length > 60) return { error: 'Naam is verplicht (max. 60 tekens)' }
  return { value: name }
}
