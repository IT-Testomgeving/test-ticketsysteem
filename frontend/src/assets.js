export const ASSET_TYPES = ['Laptop', 'Desktop', 'Monitor', 'Printer', 'Telefoon', 'Tablet', 'Server', 'Netwerk', 'Overig']
export const ASSET_STATUSES = ['In gebruik', 'Op voorraad', 'In reparatie', 'Afgeschreven']

import { Laptop, Monitor, Printer, Smartphone, Tablet, Server, Network, Package } from './icons.js'

// Icoon per apparaattype (component; gebruik als <TypeIcon type="Laptop" />).
export const TYPE_ICONS = {
  Laptop, Desktop: Monitor, Monitor, Printer, Telefoon: Smartphone,
  Tablet, Server, Netwerk: Network, Overig: Package
}

const DAY = 24 * 60 * 60 * 1000

// Dagen tot het einde van de garantie (negatief = verlopen), of null zonder datum.
export function warrantyDays(asset, today = new Date()) {
  if (!asset.warranty_until) return null
  const end = Date.parse(asset.warranty_until + 'T23:59:59')
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  return Math.floor((end - start) / DAY)
}

export function warrantyBadge(asset, today = new Date()) {
  if (asset.status === 'Afgeschreven') return null
  const days = warrantyDays(asset, today)
  if (days === null) return null
  if (days < 0) return { text: 'Garantie verlopen', tone: 'bg-slate-200 text-slate-700' }
  if (days <= 60) return { text: `Garantie nog ${days} ${days === 1 ? 'dag' : 'dagen'}`, tone: 'bg-amber-200 text-amber-900' }
  return null
}

export function assetLabel(asset) {
  return `${asset.brand_model}${asset.asset_tag ? ` (${asset.asset_tag})` : ''}`
}
