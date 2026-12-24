// Grijze vlakken in de vorm van de inhoud, zolang die nog laadt.
export function SkeletonLines({ rows = 3, label = 'Laden' }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 py-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton h-4 w-10 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4" style={{ width: `${70 - (i % 3) * 15}%` }} />
            <div className="skeleton h-3" style={{ width: `${40 - (i % 2) * 10}%` }} />
          </div>
        </div>
      ))}
      <span className="sr-only">{label}…</span>
    </div>
  )
}

export function SkeletonPanel({ label = 'Laden' }) {
  return (
    <section className="bg-white rounded-xl shadow p-4" role="status" aria-label={label}>
      <div className="skeleton h-5 w-1/3 mb-4" />
      <div className="grid grid-cols-2 gap-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="space-y-2"><div className="skeleton h-3 w-1/2" /><div className="skeleton h-4 w-3/4" /></div>
        ))}
      </div>
      <span className="sr-only">{label}…</span>
    </section>
  )
}
