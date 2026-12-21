// Deadlines (SLA) in werktijd: maandag t/m vrijdag 8:30-17:00, Nederlandse tijd.
// Nederlandse feestdagen en door beheerders ingestelde vrije dagen tellen niet mee.
// Tijdens "Wacht op klant" staat de klok stil.

export const TIME_ZONE = 'Europe/Amsterdam'
export const DAY_START = 8 * 60 + 30 // 8:30 in minuten
export const DAY_END = 17 * 60 // 17:00
const WORKDAY = DAY_END - DAY_START // 510 minuten

export const SLA_MINUTES = {
  Kritiek: 4 * 60,
  Hoog: WORKDAY,
  Normaal: 3 * WORKDAY,
  Laag: 5 * WORKDAY
}

export const CLOSED_STATUSES = ['Opgelost', 'Gesloten']
export const PAUSE_STATUS = 'Wacht op klant'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

// ---------- Feestdagen ----------

// Paaszondag (algoritme van Meeus/Jones/Butcher), als UTC-datum.
function easter(year) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return Date.UTC(year, month - 1, day)
}

const iso = ms => new Date(ms).toISOString().slice(0, 10)
const holidayCache = new Map()

// Vrije feestdagen in Nederland voor een jaar: { 'YYYY-MM-DD': naam }.
// Bevrijdingsdag alleen in lustrumjaren; Koningsdag op zondag schuift naar zaterdag.
export function dutchHolidays(year) {
  if (holidayCache.has(year)) return holidayCache.get(year)
  const e = easter(year)
  let kingsDay = Date.UTC(year, 3, 27)
  if (new Date(kingsDay).getUTCDay() === 0) kingsDay -= DAY

  const days = {
    [iso(Date.UTC(year, 0, 1))]: 'Nieuwjaarsdag',
    [iso(e + DAY)]: 'Tweede Paasdag',
    [iso(kingsDay)]: 'Koningsdag',
    [iso(e + 39 * DAY)]: 'Hemelvaartsdag',
    [iso(e + 50 * DAY)]: 'Tweede Pinksterdag',
    [iso(Date.UTC(year, 11, 25))]: 'Eerste Kerstdag',
    [iso(Date.UTC(year, 11, 26))]: 'Tweede Kerstdag'
  }
  if (year % 5 === 0) days[iso(Date.UTC(year, 4, 5))] = 'Bevrijdingsdag'
  holidayCache.set(year, days)
  return days
}

// Maakt een controlefunctie voor vrije dagen (feestdagen + extra dagen 'YYYY-MM-DD').
export function makeIsOffDay(extraDays = []) {
  const extra = new Set(extraDays)
  return dateString => extra.has(dateString) || Boolean(dutchHolidays(Number(dateString.slice(0, 4)))[dateString])
}

const defaultIsOffDay = makeIsOffDay()

// ---------- Rekenen in "wandklok"-tijd ----------

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23'
})

function toWall(date) {
  const p = Object.fromEntries(formatter.formatToParts(date).map(x => [x.type, x.value]))
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
}

function fromWall(wall) {
  let guess = wall - (toWall(new Date(wall)) - wall)
  guess = wall - (toWall(new Date(guess)) - guess)
  return new Date(guess)
}

const startOfDay = wall => wall - (wall % DAY)
const isWeekend = wall => [0, 6].includes(new Date(wall).getUTCDay())

function isWorkday(wall, isOffDay) {
  return !isWeekend(wall) && !isOffDay(iso(startOfDay(wall)))
}

function nextWorkdayStart(wall, isOffDay) {
  let next = startOfDay(wall) + DAY
  for (let guard = 0; guard < 400 && !isWorkday(next, isOffDay); guard++) next += DAY
  return next + DAY_START * MINUTE
}

// Telt werkminuten op bij een moment en geeft de deadline terug.
export function addBusinessMinutes(start, minutes, isOffDay = defaultIsOffDay) {
  let wall = toWall(new Date(start))
  let left = minutes

  for (let guard = 0; guard < 5000; guard++) {
    if (!isWorkday(wall, isOffDay)) {
      wall = nextWorkdayStart(wall, isOffDay)
      continue
    }
    const minute = Math.floor((wall % DAY) / MINUTE)
    if (minute < DAY_START) {
      wall = startOfDay(wall) + DAY_START * MINUTE
      continue
    }
    if (minute >= DAY_END) {
      wall = nextWorkdayStart(wall, isOffDay)
      continue
    }
    const available = startOfDay(wall) + DAY_END * MINUTE - wall
    if (left * MINUTE <= available) return fromWall(wall + left * MINUTE)
    left -= available / MINUTE
    wall = nextWorkdayStart(wall, isOffDay)
  }
  throw new Error('Deadline berekenen mislukt')
}

// Aantal werkminuten tussen twee momenten (bijv. hoe lang een ticket wachtte).
export function businessMinutesBetween(from, to, isOffDay = defaultIsOffDay) {
  let a = toWall(new Date(from))
  const b = toWall(new Date(to))
  if (b <= a) return 0
  let total = 0

  for (let guard = 0; guard < 5000 && a < b; guard++) {
    const dayStart = startOfDay(a)
    if (isWorkday(a, isOffDay)) {
      const open = dayStart + DAY_START * MINUTE
      const close = dayStart + DAY_END * MINUTE
      const s = Math.max(a, open)
      const e = Math.min(b, close)
      if (e > s) total += e - s
    }
    a = dayStart + DAY
  }
  return Math.round(total / MINUTE)
}

// Deadline vanaf aanmaken, verlengd met de werkminuten dat het ticket op de klant wachtte.
export function dueDateFor(priority, createdAt, { pausedMinutes = 0, isOffDay = defaultIsOffDay } = {}) {
  const minutes = SLA_MINUTES[priority]
  if (!minutes) return null
  return addBusinessMinutes(createdAt, minutes + Math.max(0, pausedMinutes || 0), isOffDay).toISOString()
}
