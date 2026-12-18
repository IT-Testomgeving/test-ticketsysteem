export default function Header({ title }) {
  return (
    <header className="border-b border-slate-200 bg-white px-6 py-4">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">ICTmyday Ticketsysteem</p>
          <h1 className="text-2xl font-bold">{title}</h1>
        </div>
        <span className="rounded-lg bg-lime px-3 py-1.5 text-xs font-bold tracking-wide text-navy">TESTOMGEVING</span>
      </div>
    </header>
  )
}
