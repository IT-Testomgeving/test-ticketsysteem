import { PAGES } from '../lib/constants'

export default function Sidebar({ page, onNavigate }) {
  return (
    <aside className="z-20 bg-navy p-5 text-white md:fixed md:inset-y-0 md:left-0 md:flex md:w-60 md:flex-col">
      <div className="mb-6 md:mb-8">
        <div className="rounded-xl bg-white p-3">
          <img src="/ictmyday-logo.png" alt="ICTmyday" className="mx-auto h-10 w-auto md:h-auto md:w-full" />
        </div>
        <p className="mt-3 hidden text-center text-xs text-slate-300 md:block">IT Support</p>
      </div>

      <nav className="flex flex-wrap gap-2 md:flex-col" aria-label="Hoofdmenu">
        {PAGES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            aria-current={page === id ? 'page' : undefined}
            className={`rounded-lg px-4 py-3 text-left text-sm font-medium ${
              page === id ? 'bg-lime text-navy' : 'text-white hover:bg-navy-light'
            }`}
          >
            {label}
          </button>
        ))}
        <span className="rounded-lg px-4 py-3 text-sm text-slate-400">Instellingen (binnenkort)</span>
      </nav>

      <p className="mt-auto hidden text-xs text-slate-400 md:block">ICTmyday Tickets | Testomgeving</p>
    </aside>
  )
}
