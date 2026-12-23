import { TYPE_ICONS } from './assets.js'

export default function TypeIcon({ type, size = 15 }) {
  const Comp = TYPE_ICONS[type] || TYPE_ICONS.Overig
  return <Comp size={size} aria-hidden="true" className="inline-block align-[-2px] text-slate-500" />
}
