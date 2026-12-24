from harness import *
import json, urllib.request

p, browser = launch()
errors = []
with server() as base:
    # Installeerbaar: manifest, iconen, service worker
    man = json.loads(urllib.request.urlopen(base + "/manifest.webmanifest").read())
    assert man["display"] == "standalone" and man["short_name"] == "Tickets"
    for icon in man["icons"]:
        assert urllib.request.urlopen(base + icon["src"]).status == 200
    page = new_page(browser, errors)
    login(page, base, "ict")
    assert page.title() == "ICTmyday Tickets"
    page.wait_for_function("navigator.serviceWorker.getRegistration().then(r => !!r)", timeout=10000)
    assert page.evaluate("document.querySelector('link[rel=manifest]').href").endswith("/manifest.webmanifest")

    # Snelkoppeling van de app: #nieuw opent Nieuw ticket
    page.goto(base + "/#nieuw")
    page.get_by_role("heading", name="Nieuw ticket", exact=True).first.wait_for()

    # Telefoon: menu ingeklapt, knoppen groot genoeg
    phone = new_page(browser, errors, width=390, height=844)
    login(phone, base, "ict")
    api(phone, "POST", "/api/tickets", {"title": "Printer doet het niet"})
    phone.reload()
    nav = phone.get_by_role("navigation", name="Hoofdmenu")
    shown = lambda: phone.evaluate("() => document.getElementById('hoofdmenu').getBoundingClientRect().right > 10")
    menu = phone.get_by_role("button", name="Menu", exact=True)
    phone.wait_for_timeout(300)
    assert not shown()
    # Niets breder dan het scherm, en de menuknop blijft bereikbaar na scrollen
    assert phone.evaluate("() => document.documentElement.scrollWidth") <= 390
    phone.mouse.wheel(0, 1500); phone.wait_for_timeout(300)
    assert menu.is_visible() and menu.bounding_box()["y"] >= 0, menu.bounding_box()
    assert menu.bounding_box()["height"] >= 44
    phone.screenshot(path=SHOTS + "mobiel_dicht.png")
    # Bovenrand (iPhone/Safari) heeft dezelfde kleur als de bovenbalk: geen waas
    tc = lambda: phone.evaluate("() => document.querySelector('meta[name=theme-color]').content")
    hb = lambda: phone.evaluate("() => getComputedStyle(document.querySelector('header')).backgroundColor")
    to_rgb = lambda h: "rgb(%d, %d, %d)" % tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
    assert to_rgb(tc()) == hb(), (tc(), hb())
    assert phone.evaluate("() => document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]').content") == "default"
    menu.click(); phone.wait_for_timeout(300)
    assert shown()
    phone.screenshot(path=SHOTS + "mobiel_menu.png")
    phone.keyboard.press("Escape"); phone.wait_for_timeout(300)
    assert not shown()
    menu.click(); phone.wait_for_timeout(300)
    # Ook de onderste menu-items zijn bereikbaar (menu scrolt)
    last = nav.get_by_role("button").last
    last.scroll_into_view_if_needed(); assert last.is_visible()
    nav.get_by_role("button", name="Alle tickets").click(); phone.wait_for_timeout(300)
    assert not shown()
    phone.get_by_text("Printer doet het niet").wait_for()
    h = phone.get_by_role("button", name="Details & reacties").first.bounding_box()["height"]
    assert h >= 44, h
    phone.screenshot(path=SHOTS + "mobiel_tickets.png", full_page=False)
    # Balk onderin en + knop
    bar = phone.get_by_role("navigation", name="Snelmenu")
    for name in ["Start", "Tickets", "Mijn", "Agenda", "Menu openen"]:
        assert bar.get_by_role("button", name=name, exact=True).bounding_box()["height"] >= 48, name
    fab = phone.get_by_role("button", name="Nieuw ticket maken")
    fb = fab.bounding_box(); bb = bar.bounding_box()
    assert fb["y"] + fb["height"] <= bb["y"], (fb, bb)
    # Vegen naar links = oppakken, naar rechts = status kiezen
    def swipe(row, dx):
        phone.evaluate("""([el, dx]) => {
          const r = el.getBoundingClientRect(); const y = r.top + 40; const x = r.left + r.width / 2
          const t = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: y })
          el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(x)], bubbles: true }))
          el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(x + dx / 3)], bubbles: true }))
          el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(x + dx)], bubbles: true }))
          el.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }))
        }""", [row.element_handle(), dx])
    row = phone.locator("[data-ticket-row]", has_text="Printer doet het niet")
    swipe(row, -120)
    phone.get_by_text("opgepakt", exact=False).first.wait_for()
    swipe(row, 120)
    sheet = phone.get_by_role("dialog", name="Status ticket", exact=False)
    sheet.get_by_role("button", name="Wacht op klant").click()
    phone.wait_for_timeout(500)
    t = [x for x in db(base)["tickets"] if x["title"] == "Printer doet het niet"][0]
    assert t["status"] == "Wacht op klant" and t["assigned_to"], t
    # Ticket als volledig scherm met tabbladen
    phone.get_by_role("button", name="Details & reacties").first.click()
    dlg = phone.get_by_role("dialog")
    dlg.get_by_role("tab", name="Info", exact=True).wait_for()
    assert not dlg.get_by_role("region", name="Checklist").is_visible()
    dlg.get_by_role("tab", name="Werk", exact=True).click()
    dlg.get_by_role("region", name="Checklist").wait_for()
    box = phone.get_by_role("dialog").bounding_box()
    assert box["width"] >= 389, box
    print("app mobiel ok, paginafouten:", errors)
browser.close(); p.stop()
