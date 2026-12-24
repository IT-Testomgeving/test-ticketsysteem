// Instellingen worden per browser bewaard (localStorage).
// Er is nog geen accountsysteem, dus ze gelden per apparaat en niet per gebruiker.

const STORAGE_KEY = 'ictmyday-tickets-instellingen'

// Moet overeenkomen met SORTS in ticketFilters.js
const SORT_IDS = ['nieuwste', 'oudste', 'prioriteit', 'deadline', 'gewijzigd']

export const PRIORITIES = ['Laag', 'Normaal', 'Hoog', 'Kritiek']

export const START_PAGES = [
  ['dashboard', 'Dashboard'],
  ['tickets', 'Alle tickets'],
  ['nieuw', 'Nieuw ticket']
]

export const REFRESH_OPTIONS = [
  [0, 'Uit'],
  [30, 'Elke 30 seconden'],
  [60, 'Elke minuut'],
  [300, 'Elke 5 minuten']
]

export const THEMES = [['systeem', 'Zoals Windows/telefoon'], ['licht', 'Licht'], ['donker', 'Donker']]
export const FONT_SIZES = [['klein', 'Klein'], ['normaal', 'Normaal'], ['groot', 'Groot']]

export const DEFAULT_SETTINGS = {
  startPage: 'dashboard',
  defaultFilter: 'Alle',
  defaultPriority: 'Normaal',
  confirmDelete: true,
  refreshSeconds: 30,
  defaultSort: 'nieuwste',
  theme: 'systeem',
  compact: false,
  fontSize: 'normaal',
  ticketView: 'lijst',
  desktopNotify: false
}

function isValid(key, value, statuses) {
  switch (key) {
    case 'startPage':
      return START_PAGES.some(([id]) => id === value)
    case 'defaultFilter':
      return value === 'Alle' || statuses.includes(value)
    case 'defaultPriority':
      return PRIORITIES.includes(value)
    case 'confirmDelete':
      return typeof value === 'boolean'
    case 'defaultSort':
      return SORT_IDS.includes(value)
    case 'theme':
      return THEMES.some(([id]) => id === value)
    case 'fontSize':
      return FONT_SIZES.some(([id]) => id === value)
    case 'desktopNotify':
      return typeof value === 'boolean'
    case 'ticketView':
      return ['lijst', 'bord'].includes(value)
    case 'compact':
      return typeof value === 'boolean'
    case 'refreshSeconds':
      return REFRESH_OPTIONS.some(([seconds]) => seconds === value)
    default:
      return false
  }
}

export function loadSettings(statuses) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}')
    const settings = { ...DEFAULT_SETTINGS }

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (key in stored && isValid(key, stored[key], statuses)) {
        settings[key] = stored[key]
      }
    }

    return settings
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

// Donker of licht, afhankelijk van de keuze en (bij 'systeem') de instelling van het apparaat.
export function isDark(theme) {
  if (theme === 'donker') return true
  if (theme === 'licht') return false
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true
}

// Zet de klassen op <html>; ook vóór het eerste scherm (geen witte flits).
export function applyAppearance(settings) {
  const root = document.documentElement
  root.classList.toggle('dark', isDark(settings.theme))
  root.classList.toggle('compact', Boolean(settings.compact))
  root.classList.toggle('text-klein', settings.fontSize === 'klein')
  root.classList.toggle('text-groot', settings.fontSize === 'groot')
  // Bovenrand van Safari/de app in dezelfde kleur als de bovenbalk (wit, of donker in donkere modus)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark(settings.theme) ? '#121c2e' : '#ffffff')
}

export function saveSettings(settings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}
