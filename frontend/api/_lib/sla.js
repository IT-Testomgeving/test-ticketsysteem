// Deadlines (SLA) in werktijd: maandag t/m vrijdag 8:30-17:00, Nederlandse tijd.
// Feestdagen worden (nog) niet overgeslagen.

export const TIME_ZONE = 'Europe/Amsterdam'
export const DAY_START = 8 * 60 + 30 // 8:30 in minuten
export const DAY_END = 17 * 60 // 17:00
const WORKDAY = DAY_END - DAY_START // 510 minuten

// Deadline per prioriteit, in werkminuten.
export const SLA_MINUTES = {
  Kritiek: 4 * 60,
  Hoog: WORKDAY,
  Normaal: 3 * WORKDAY,
  Laag: 5 * WORKDAY
}

export const CLOSED_STATUSES = ['Opgelost', 'Gesloten']

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23'
})

// Echte tijd -> "wandklok"-tijd in Nederland, uitgedrukt als UTC-milliseconden.
function toWall(date) {
  const p = Object.fromEntries(formatter.formatToParts(date).map(x => [x.type, x.value]))
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
}

// Wandklok-tijd -> echte tijd (twee rondes, zodat zomer-/wintertijd klopt).
function fromWall(wall) {
  let guess = wall - (toWall(new Date(wall)) - wall)
  guess = wall - (toWall(new Date(guess)) - guess)
  return new Date(guess)
}

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

function minuteOfDay(wall) {
  return Math.floor((wall % DAY) / MINUTE)
}

function isWeekend(wall) {
  const weekday = new Date(wall).getUTCDay()
  return weekday === 0 || weekday === 6
}

function startOfNextWorkday(wall) {
  let next = wall - (wall % DAY) + DAY + DAY_START * MINUTE
  while (isWeekend(next)) next += DAY
  return next
}

// Telt een aantal werkminuten op bij een moment en geeft de deadline terug.
export function addBusinessMinutes(start, minutes) {
  let wall = toWall(new Date(start))
  let left = minutes

  for (let guard = 0; guard < 1000; guard++) {
    if (isWeekend(wall)) {
      wall = startOfNextWorkday(wall - DAY) // naar maandag 8:30
      while (isWeekend(wall)) wall = startOfNextWorkday(wall)
      continue
    }

    const minute = minuteOfDay(wall)
    if (minute < DAY_START) {
      wall += (DAY_START - minute) * MINUTE - (wall % MINUTE)
      continue
    }
    if (minute >= DAY_END) {
      wall = startOfNextWorkday(wall)
      continue
    }

    const available = (DAY_END * MINUTE) - (wall % DAY)
    if (left * MINUTE <= available) {
      return fromWall(wall + left * MINUTE)
    }
    left -= available / MINUTE
    wall = startOfNextWorkday(wall)
  }

  throw new Error('Deadline berekenen mislukt')
}

export function dueDateFor(priority, createdAt) {
  const minutes = SLA_MINUTES[priority]
  if (!minutes) return null
  return addBusinessMinutes(createdAt, minutes).toISOString()
}
