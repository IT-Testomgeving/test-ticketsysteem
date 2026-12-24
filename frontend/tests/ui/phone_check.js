(W) => {
  const out = []
  const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[inert]') }
  const doc = document.documentElement.scrollWidth
  if (doc > W + 1) out.push('pagina breder: ' + doc)
  // elementen die buiten het scherm steken, niet binnen een scrollblok
  const scrollParent = el => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return p } return null }
  for (const el of document.querySelectorAll('main *, header *, [role=dialog] *')) {
    if (!vis(el) || getComputedStyle(el).position === 'fixed') continue
    const r = el.getBoundingClientRect()
    if ((r.right > W + 1 || r.left < -1) && !scrollParent(el) && !el.closest('.sr-only')) { out.push('steekt uit: ' + el.tagName + '.' + String(el.className).slice(0, 50) + ' ' + Math.round(r.left) + '-' + Math.round(r.right)); if (out.length > 12) break }
  }
  // tikdoelen
  let small = []
  for (const el of document.querySelectorAll('button, a[href], select, input:not([type=hidden]):not([type=file]), textarea, [role=tab]')) {
    if (!vis(el)) continue
    const r = el.getBoundingClientRect()
    if (r.bottom < 0 || r.top > 4000) continue
    const t = el.type === 'checkbox' || el.type === 'radio'
    const min = t ? 20 : 32
    if (r.height < min || (!t && r.width < 24)) small.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 25) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))
  }
  if (small.length) out.push('klein tikdoel (' + small.length + '): ' + small.slice(0, 6).join(' | '))
  // invoer < 16px -> iOS zoomt in
  const zoom = [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, textarea')].filter(vis).filter(e => parseFloat(getComputedStyle(e).fontSize) < 16)
  if (zoom.length) out.push('invoer kleiner dan 16px (' + zoom.length + ')')
  // tekst kleiner dan 12px
  const tiny = new Set()
  for (const el of document.querySelectorAll('main *, header *, [role=dialog] *')) {
    if (!vis(el) || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue
    const fs = parseFloat(getComputedStyle(el).fontSize)
    if (fs < 12) tiny.add(fs + 'px ' + (el.textContent || '').trim().slice(0, 20))
  }
  if (tiny.size) out.push('tekst < 12px (' + tiny.size + '): ' + [...tiny].slice(0, 5).join(' | '))
  return out
}