import { PRIORITY_STYLES, STATUS_STYLES } from '../lib/constants'

export const inputClass =
  'rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy placeholder:text-slate-400 ' +
  'focus:border-navy focus:outline-none focus:ring-2 focus:ring-lime'

const buttonVariants = {
  primary: 'bg-lime text-navy font-bold hover:brightness-95',
  secondary: 'border border-slate-300 bg-white text-navy hover:bg-slate-50',
  danger: 'bg-red-50 text-red-700 hover:bg-red-100',
}

export function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition
        focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2
        disabled:cursor-not-allowed disabled:opacity-50 ${buttonVariants[variant]} ${className}`}
      {...props}
    />
  )
}

export function Card({ className = '', ...props }) {
  return <section className={`rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 ${className}`} {...props} />
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
    </label>
  )
}

export function StatusBadge({ status }) {
  return <Pill className={STATUS_STYLES[status] ?? STATUS_STYLES.Open}>{status}</Pill>
}

export function PriorityBadge({ priority }) {
  return <Pill className={PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.Normaal}>{priority}</Pill>
}

function Pill({ className, children }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}>
      {children}
    </span>
  )
}
