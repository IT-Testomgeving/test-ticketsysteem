// Persoonlijke lijstjes per gebruiker, bewaard in deze browser: vastgepinde tickets en recent bekeken.
const key = (kind, userId) => `ictmyday-${kind}-${userId || 'anoniem'}`

function read(kind, userId) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key(kind, userId)) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function write(kind, userId, list) {
  try {
    window.localStorage.setItem(key(kind, userId), JSON.stringify(list))
  } catch {
    // Opslag vol of uitgeschakeld: dan alleen voor deze sessie.
  }
}

export const loadPins = userId => read('vastgepind', userId).filter(id => Number.isInteger(id))
export const savePins = (userId, ids) => write('vastgepind', userId, ids)

export const loadRecent = userId => read('recent', userId).filter(r => r && ['ticket', 'klant'].includes(r.kind) && Number.isInteger(r.id))

// Zet bovenaan, zonder dubbele, maximaal 10.
export function pushRecent(userId, item) {
  const list = [item, ...loadRecent(userId).filter(r => !(r.kind === item.kind && r.id === item.id))].slice(0, 10)
  write('recent', userId, list)
  return list
}
