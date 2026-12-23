// Hulpfuncties voor projecten (los van de componenten, zodat ze te testen zijn).
const PRIOS = ['Laag', 'Normaal', 'Hoog', 'Kritiek']

export function formatHours(minutes) {
  const m = Math.round(minutes)
  const h = Math.floor(m / 60)
  const rest = m % 60
  if (!h) return `${rest}m`
  return rest ? `${h}u ${rest}m` : `${h}u`
}

export function dmy(date) {
  if (!date) return ''
  const [y, mo, d] = String(date).slice(0, 10).split('-')
  return `${Number(d)}-${Number(mo)}-${y}`
}

// Dagen tot een datum (YYYY-MM-DD), vandaag = 0, verleden negatief.
export function daysLeft(date, now = new Date()) {
  if (!date) return null
  const [y, m, d] = String(date).slice(0, 10).split('-').map(Number)
  const target = Date.UTC(y, m - 1, d)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target - today) / 86400000)
}

// Fasen <-> tekst ("Fase" / "- taak [Hoog]")
export function phasesToText(phases) {
  return (phases || []).map(ph => [ph.name, ...ph.tasks.map(t => `- ${t.title}${t.priority && t.priority !== 'Normaal' ? ` [${t.priority}]` : ''}`)].join('\n')).join('\n')
}

export function textToPhases(text) {
  const phases = []
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (/^[-*•]\s*/.test(line)) {
      let title = line.replace(/^[-*•]\s*/, '')
      let priority = 'Normaal'
      const m = /\s*\[(laag|normaal|hoog|kritiek)\]\s*$/i.exec(title)
      if (m) {
        priority = PRIOS.find(p => p.toLowerCase() === m[1].toLowerCase())
        title = title.slice(0, m.index)
      }
      if (!title) continue
      if (!phases.length) phases.push({ name: 'Taken', tasks: [] })
      phases.at(-1).tasks.push({ title, priority })
    } else {
      phases.push({ name: line, tasks: [] })
    }
  }
  return phases
}
