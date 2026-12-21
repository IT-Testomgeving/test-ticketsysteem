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

export const DEFAULT_SETTINGS = {
  startPage: 'dashboard',
  defaultFilter: 'Alle',
  defaultPriority: 'Normaal',
  confirmDelete: true,
  refreshSeconds: 30,
  defaultSort: 'nieuwste'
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

export function saveSettings(settings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}
