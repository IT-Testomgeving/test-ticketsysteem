// Kleine, veilige opmaak voor kennisbankartikelen. Er wordt nooit HTML ingevoegd:
// alles wordt als React-elementen opgebouwd.
//   # Kop / ## Subkop, - opsomming, 1. genummerd, ```code```, `code`, **vet**, links (https://...)

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)]+)/g

function inline(text, keyPrefix) {
  return text.split(INLINE).filter(Boolean).map((part, i) => {
    const key = `${keyPrefix}-${i}`
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={key}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={key} className="bg-slate-100 rounded px-1 text-[0.9em]">{part.slice(1, -1)}</code>
    }
    if (/^https?:\/\//.test(part)) {
      return <a key={key} href={part} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline break-all">{part}</a>
    }
    return part
  })
}

export function renderArticle(body) {
  const lines = String(body || '').replace(/\r/g, '').split('\n')
  const out = []
  let list = null
  let paragraph = []

  const flushParagraph = () => {
    if (paragraph.length) {
      out.push(<p key={`p${out.length}`} className="mb-3">{inline(paragraph.join(' '), `p${out.length}`)}</p>)
      paragraph = []
    }
  }
  const flushList = () => {
    if (list) {
      const Tag = list.ordered ? 'ol' : 'ul'
      out.push(
        <Tag key={`l${out.length}`} className={`mb-3 pl-6 ${list.ordered ? 'list-decimal' : 'list-disc'}`}>
          {list.items.map((item, i) => <li key={i}>{inline(item, `li${out.length}-${i}`)}</li>)}
        </Tag>
      )
      list = null
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    if (line.trim().startsWith('```')) {
      flushParagraph(); flushList()
      const code = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++])
      out.push(<pre key={`c${out.length}`} className="mb-3 bg-slate-900 text-slate-100 rounded-md px-3 py-2 overflow-x-auto text-sm"><code>{code.join('\n')}</code></pre>)
      continue
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line)
    if (heading) {
      flushParagraph(); flushList()
      const level = heading[1].length
      const cls = level === 1 ? 'text-base font-semibold mt-4 mb-2' : 'text-lg font-semibold mt-3 mb-2'
      out.push(level === 1
        ? <h3 key={`h${out.length}`} className={cls}>{inline(heading[2], `h${out.length}`)}</h3>
        : <h4 key={`h${out.length}`} className={cls}>{inline(heading[2], `h${out.length}`)}</h4>)
      continue
    }

    const bullet = /^\s*[-*]\s+(.*)$/.exec(line)
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    if (bullet || numbered) {
      flushParagraph()
      const ordered = Boolean(numbered)
      if (!list || list.ordered !== ordered) { flushList(); list = { ordered, items: [] } }
      list.items.push((bullet || numbered)[1])
      continue
    }

    if (!line.trim()) { flushParagraph(); flushList(); continue }
    flushList()
    paragraph.push(line.trim())
  }
  flushParagraph(); flushList()
  return out
}
