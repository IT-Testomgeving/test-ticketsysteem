import { useEffect, useState } from 'react'
import {
  DEFAULT_SETTINGS,
  PRIORITIES,
  REFRESH_OPTIONS,
  START_PAGES,
  THEMES,
  FONT_SIZES
} from './settings.js'
import CategoriesAdmin from './CategoriesAdmin.jsx'
import SlaSettings from './SlaSettings.jsx'
import JobsPanel from './JobsPanel.jsx'
import TemplatesSettings from './TemplatesSettings.jsx'
import TeamsPanel from './TeamsPanel.jsx'
import { NotificationPrefs, NotificationLog } from './NotificationSettings.jsx'
import { SORTS } from './ticketFilters.js'

export default function SettingsPage({
  settings,
  onChange,
  onReset,
  statuses,
  ticketCount,
  saveFailed,
  user,
  categories = [],
  onReloadCategories,
  templates = [],
  onReloadTemplates
}) {
  const [health, setHealth] = useState({ state: 'bezig', checkedAt: null })

  async function checkHealth() {
    setHealth({ state: 'bezig', checkedAt: null })

    try {
      const response = await fetch('/api/health')
      if (!response.ok) throw new Error()
      const data = await response.json()
      setHealth({
        state: data.status === 'online' ? 'online' : 'fout',
        checkedAt: new Date()
      })
    } catch {
      setHealth({ state: 'fout', checkedAt: new Date() })
    }
  }

  useEffect(() => {
    checkHealth()
  }, [])

  const isDefault = Object.keys(DEFAULT_SETTINGS).every(
    key => settings[key] === DEFAULT_SETTINGS[key]
  )

  const healthLabel = {
    bezig: 'Controleren...',
    online: 'Online',
    fout: 'Niet bereikbaar'
  }[health.state]

  const healthColor = {
    bezig: 'bg-slate-100 text-slate-700',
    online: 'bg-green-100 text-green-800',
    fout: 'bg-red-100 text-red-800'
  }[health.state]

  return (
    <div className="grid lg:grid-cols-3 gap-6">

      <section className="lg:col-span-2 bg-white rounded-xl shadow p-5">
        <h3 className="text-base font-semibold mb-1">Weergave en gedrag</h3>
        <p className="text-sm text-slate-500 mb-6">
          Wijzigingen worden direct opgeslagen in deze browser.
        </p>

        {saveFailed && (
          <p role="alert" className="bg-amber-100 text-amber-900 p-3 rounded mb-5 text-sm">
            Deze browser staat opslaan niet toe. De instellingen gelden alleen
            tot je de pagina sluit.
          </p>
        )}

        <div className="space-y-5">

          <fieldset className="rounded-lg border p-4 space-y-4" aria-label="Weergave">
            <legend className="font-semibold px-1">Weergave</legend>
            <div>
              <span className="block text-sm text-slate-500 mb-2">Thema</span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Thema">
                {THEMES.map(([id, label]) => (
                  <label key={id} className={`border rounded-md px-3 py-1.5 cursor-pointer ${settings.theme === id ? 'ring-2 ring-blue-500 font-semibold' : ''}`}>
                    <input type="radio" name="theme" className="sr-only" checked={settings.theme === id} onChange={() => onChange({ theme: id })} />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="block text-sm text-slate-500 mb-2">Lettergrootte</span>
              <select className="w-full border rounded-md px-3 py-2" value={settings.fontSize} onChange={e => onChange({ fontSize: e.target.value })}>
                {FONT_SIZES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" className="mt-1 h-5 w-5" checked={settings.compact} onChange={e => onChange({ compact: e.target.checked })} />
              <span>
                <span className="font-semibold block">Compacte weergave</span>
                <span className="block text-sm text-slate-500">Kleinere ticketkaarten zonder omschrijving, zodat er meer op het scherm passen.</span>
              </span>
            </label>
          </fieldset>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5"
              checked={settings.desktopNotify}
              onChange={async e => {
                const on = e.target.checked
                if (on && 'Notification' in window && Notification.permission !== 'granted') {
                  const answer = await Notification.requestPermission()
                  if (answer !== 'granted') return window.alert('Je browser staat meldingen niet toe. Zet ze aan in de browserinstellingen van deze site.')
                }
                onChange({ desktopNotify: on })
              }}
            />
            <span>
              <span className="font-semibold block">Desktopmeldingen</span>
              <span className="block text-sm text-slate-500">
                Een melding van Windows als iemand je @noemt of een ticket aan je toewijst, zolang het ticketsysteem in een tabblad open staat.
              </span>
            </span>
          </label>

          <label className="block">
            <span className="font-semibold">Startpagina</span>
            <span className="block text-sm text-slate-500">
              Welke pagina je ziet als je het ticketsysteem opent.
            </span>
            <select
              className="w-full border rounded-md px-3 py-2 mt-2"
              value={settings.startPage}
              onChange={e => onChange({ startPage: e.target.value })}
            >
              {START_PAGES.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold">Standaard statusfilter</span>
            <span className="block text-sm text-slate-500">
              Welke tickets je standaard te zien krijgt.
            </span>
            <select
              className="w-full border rounded-md px-3 py-2 mt-2"
              value={settings.defaultFilter}
              onChange={e => onChange({ defaultFilter: e.target.value })}
            >
              {['Alle', ...statuses].map(status => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold">Standaard sortering</span>
            <span className="block text-sm text-slate-500">
              Hoe de ticketlijst standaard gesorteerd is.
            </span>
            <select
              className="w-full border rounded-md px-3 py-2 mt-2"
              value={settings.defaultSort}
              onChange={e => onChange({ defaultSort: e.target.value })}
            >
              {SORTS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold">Standaardprioriteit nieuw ticket</span>
            <span className="block text-sm text-slate-500">
              Vooraf gekozen prioriteit bij het aanmaken van een ticket.
            </span>
            <select
              className="w-full border rounded-md px-3 py-2 mt-2"
              value={settings.defaultPriority}
              onChange={e => onChange({ defaultPriority: e.target.value })}
            >
              {PRIORITIES.map(p => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold">Tickets automatisch verversen</span>
            <span className="block text-sm text-slate-500">
              Haalt de ticketlijst opnieuw op, zodat je wijzigingen van collega's ziet.
            </span>
            <select
              className="w-full border rounded-md px-3 py-2 mt-2"
              value={settings.refreshSeconds}
              onChange={e => onChange({ refreshSeconds: Number(e.target.value) })}
            >
              {REFRESH_OPTIONS.map(([seconds, label]) => (
                <option key={seconds} value={seconds}>{label}</option>
              ))}
            </select>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5"
              checked={settings.confirmDelete}
              onChange={e => onChange({ confirmDelete: e.target.checked })}
            />
            <span>
              <span className="font-semibold block">Bevestiging vragen bij verwijderen</span>
              <span className="block text-sm text-slate-500">
                Na het verwijderen kun je het nog 10 seconden ongedaan maken.
              </span>
            </span>
          </label>

        </div>

        <div className="border-t mt-6 pt-5">
          <button
            type="button"
            disabled={isDefault}
            onClick={onReset}
            className="border rounded-md px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer disabled:cursor-default"
          >
            Standaardinstellingen herstellen
          </button>
        </div>
      </section>

      <section className="bg-white rounded-xl shadow p-5 h-fit">
        <h3 className="text-base font-semibold mb-5">Systeem</h3>

        <dl className="space-y-4 text-sm">
          <div>
            <dt className="text-slate-500">API-status</dt>
            <dd className="mt-1 flex items-center gap-3">
              <span className={`rounded-full px-3 py-1 font-semibold ${healthColor}`}>
                {healthLabel}
              </span>
              <button
                type="button"
                onClick={checkHealth}
                disabled={health.state === 'bezig'}
                className="text-blue-700 underline disabled:opacity-50"
              >
                Opnieuw controleren
              </button>
            </dd>
            {health.checkedAt && (
              <dd className="text-xs text-slate-500 mt-1">
                Gecontroleerd om {health.checkedAt.toLocaleTimeString('nl-NL')}
              </dd>
            )}
          </div>

          <div>
            <dt className="text-slate-500">Aantal tickets</dt>
            <dd className="mt-1 font-semibold">{ticketCount}</dd>
          </div>

          <div>
            <dt className="text-slate-500">Omgeving</dt>
            <dd className="mt-1 font-semibold">Testomgeving</dd>
          </div>

          {user && (
            <div>
              <dt className="text-slate-500">Ingelogd als</dt>
              <dd className="mt-1 font-semibold">{user.full_name || user.email}</dd>
              <dd className="text-xs text-slate-500">{user.email}</dd>
            </div>
          )}

          <div>
            <dt className="text-slate-500">Opslag van instellingen</dt>
            <dd className="mt-1">
              Per browser: op een ander apparaat stel je ze opnieuw in.
            </dd>
          </div>
        </dl>
      </section>


      {user && (
        <div className="lg:col-span-2">
          <NotificationPrefs user={user} />
        </div>
      )}

      {user && <SlaSettings user={user} />}

      {user && (
        <div className="lg:col-span-3">
          <TemplatesSettings templates={templates} categories={categories} onReload={onReloadTemplates} />
        </div>
      )}

      {user?.role === 'beheerder' && (
        <div className="lg:col-span-2">
          <CategoriesAdmin categories={categories} onReload={onReloadCategories} />
        </div>
      )}

      {user?.role === 'beheerder' && (
        <div className="lg:col-span-3">
          <NotificationLog />
        </div>
      )}

      {user?.role === 'beheerder' && (
        <div className="lg:col-span-3">
          <TeamsPanel />
        </div>
      )}

      {user?.role === 'beheerder' && (
        <div className="lg:col-span-3">
          <JobsPanel />
        </div>
      )}

    </div>
  )
}
