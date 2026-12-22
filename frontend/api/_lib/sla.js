// Deadlines (SLA) in werktijd: standaard maandag t/m vrijdag 8:30-17:00, Nederlandse tijd.
// Nederlandse feestdagen en door beheerders ingestelde vrije dagen tellen niet mee.
// Tijdens "Wacht op klant" staat de klok stil. Een contract kan eigen werktijden
// (bijv. 24/7) en eigen reactie- en oplostijden hebben.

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

// Werktijden: start/end in minuten na middernacht, days = ISO-weekdagen (1 = maandag),
// holidays = feestdagen en vrije dagen tellen niet mee.
export const DEFAULT_SCHEDULE = Object.freeze({ start: DAY_START, end: DAY_END, days: [1, 2, 3, 4, 5], holidays: true })
export const ALWAYS_SCHEDULE = Object.freeze({ start: 0, end: 24 * 60, days: [1, 2, 3, 4, 5, 6, 7], holidays: false })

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
const isoWeekday = wall => new Date(wall).getUTCDay() || 7

function normalizeSchedule(schedule) {
  const s = schedule || DEFAULT_SCHEDULE
  const days = (s.days || []).filter(d => d >= 1 && d <= 7)
  if (!days.length || !(s.end > s.start)) return DEFAULT_SCHEDULE
  return { start: s.start, end: s.end, days, holidays: s.holidays !== false }
}

function isWorkday(wall, isOffDay, sch) {
  return sch.days.includes(isoWeekday(wall)) && !(sch.holidays && isOffDay(iso(startOfDay(wall))))
}

function nextWorkdayStart(wall, isOffDay, sch) {
  let next = startOfDay(wall) + DAY
  for (let guard = 0; guard < 400 && !isWorkday(next, isOffDay, sch); guard++) next += DAY
  return next + sch.start * MINUTE
}

// Telt werkminuten op bij een moment en geeft de deadline terug.
export function addBusinessMinutes(start, minutes, isOffDay = defaultIsOffDay, schedule = DEFAULT_SCHEDULE) {
  const sch = normalizeSchedule(schedule)
  let wall = toWall(new Date(start))
  let left = minutes

  for (let guard = 0; guard < 5000; guard++) {
    if (!isWorkday(wall, isOffDay, sch)) {
      wall = nextWorkdayStart(wall, isOffDay, sch)
      continue
    }
    const minute = Math.floor((wall % DAY) / MINUTE)
    if (minute < sch.start) {
      wall = startOfDay(wall) + sch.start * MINUTE
      continue
    }
    if (minute >= sch.end) {
      wall = nextWorkdayStart(wall, isOffDay, sch)
      continue
    }
    const available = startOfDay(wall) + sch.end * MINUTE - wall
    if (left * MINUTE <= available) return fromWall(wall + left * MINUTE)
    left -= available / MINUTE
    wall = nextWorkdayStart(wall, isOffDay, sch)
  }
  throw new Error('Deadline berekenen mislukt')
}

// Aantal werkminuten tussen twee momenten (bijv. hoe lang een ticket wachtte).
export function businessMinutesBetween(from, to, isOffDay = defaultIsOffDay, schedule = DEFAULT_SCHEDULE) {
  const sch = normalizeSchedule(schedule)
  let a = toWall(new Date(from))
  const b = toWall(new Date(to))
  if (b <= a) return 0
  let total = 0

  for (let guard = 0; guard < 5000 && a < b; guard++) {
    const dayStart = startOfDay(a)
    if (isWorkday(a, isOffDay, sch)) {
      const open = dayStart + sch.start * MINUTE
      const close = dayStart + sch.end * MINUTE
      const s = Math.max(a, open)
      const e = Math.min(b, close)
      if (e > s) total += e - s
    }
    a = dayStart + DAY
  }
  return Math.round(total / MINUTE)
}

// Werktijden van een contract (of de standaard zonder contract).
export function scheduleOf(contract) {
  if (!contract || !contract.hours || contract.hours === 'kantoor') return DEFAULT_SCHEDULE
  if (contract.hours === '24/7') return ALWAYS_SCHEDULE
  return normalizeSchedule({
    start: contract.work_start, end: contract.work_end, days: contract.work_days, holidays: contract.holidays_off
  })
}

function contractMinutes(contract, key, priority) {
  const value = contract?.[key]?.[priority]
  return Number.isInteger(value) && value > 0 ? value : null
}

// Deadline vanaf aanmaken, verlengd met de werkminuten dat het ticket op de klant wachtte.
export function dueDateFor(priority, createdAt, { pausedMinutes = 0, isOffDay = defaultIsOffDay, contract = null } = {}) {
  const minutes = contractMinutes(contract, 'resolve_minutes', priority) ?? SLA_MINUTES[priority]
  if (!minutes) return null
  return addBusinessMinutes(createdAt, minutes + Math.max(0, pausedMinutes || 0), isOffDay, scheduleOf(contract)).toISOString()
}

// Uiterste moment voor de eerste reactie; alleen als het contract een reactietijd heeft.
export function responseDueFor(priority, createdAt, { isOffDay = defaultIsOffDay, contract = null } = {}) {
  const minutes = contractMinutes(contract, 'response_minutes', priority)
  if (!minutes) return null
  return addBusinessMinutes(createdAt, minutes, isOffDay, scheduleOf(contract)).toISOString()
}
