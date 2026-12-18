export const STATUSES = ['Open', 'In behandeling', 'Wacht op klant', 'Opgelost', 'Gesloten']

export const PRIORITIES = ['Laag', 'Normaal', 'Hoog', 'Kritiek']

export const PAGES = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'tickets', label: 'Alle tickets' },
  { id: 'nieuw', label: 'Nieuw ticket' },
]

export const STATUS_STYLES = {
  Open: 'bg-sky-100 text-sky-800',
  'In behandeling': 'bg-amber-100 text-amber-800',
  'Wacht op klant': 'bg-violet-100 text-violet-800',
  Opgelost: 'bg-emerald-100 text-emerald-800',
  Gesloten: 'bg-slate-200 text-slate-700',
}

export const PRIORITY_STYLES = {
  Laag: 'bg-slate-100 text-slate-700',
  Normaal: 'bg-sky-100 text-sky-800',
  Hoog: 'bg-orange-100 text-orange-800',
  Kritiek: 'bg-red-100 text-red-800',
}
