import { useDeferredValue, useMemo } from 'react'
import { suggestArticles } from './kbSearch.js'
import { BookOpen, ExternalLink } from './icons.js'

// Tijdens het typen van een nieuw ticket artikelen uit de kennisbank voorstellen.
export default function KbSuggestions({ articles, title, description, category, onOpen }) {
  const deferred = useDeferredValue(`${title}\n${description}\n${category}`)
  const found = useMemo(() => {
    const [t, d, c] = deferred.split('\n')
    if ((t + d).trim().length < 4) return []
    return suggestArticles(articles, { title: t, description: d, category: c })
  }, [articles, deferred])
  if (!found.length) return null
  return (
    <aside aria-label="Misschien helpt dit" className="border border-blue-200 bg-blue-50 rounded-md px-3 py-2.5 text-sm">
      <p className="font-medium mb-1.5 flex items-center gap-1.5"><BookOpen size={14} aria-hidden="true" /> Misschien staat de oplossing al in de kennisbank</p>
      <ul className="space-y-1">
        {found.map(a => (
          <li key={a.id}>
            <button type="button" onClick={() => onOpen(a.id)} className="text-blue-800 hover:underline cursor-pointer inline-flex items-center gap-1 text-left">
              {a.title} <ExternalLink size={12} aria-hidden="true" />
            </button>
            {a.category && <span className="text-slate-500"> · {a.category}</span>}
          </li>
        ))}
      </ul>
    </aside>
  )
}
