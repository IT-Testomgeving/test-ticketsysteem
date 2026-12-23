from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    cid = api(page, "POST", "/api/clients", {"name": "Bakkerij De Korrel"})["data"]["id"]
    api(page, "POST", "/api/tickets", {"title": "Printer doet het niet", "description": "Papier loopt vast", "priority": "Kritiek", "client_id": cid})
    api(page, "POST", "/api/tickets", {"title": "Wifi valt weg", "description": "Vooral in de middag", "priority": "Normaal"})
    page.reload()
    page.locator("[data-ticket-row]").first.wait_for()
    is_dark = lambda: page.evaluate("document.documentElement.classList.contains('dark')")
    assert not is_dark()

    # Knop in de kop
    page.get_by_role("button", name="Donkere modus").click()
    assert is_dark()
    bg = page.evaluate("getComputedStyle(document.querySelector('[data-ticket-row]').closest('.bg-white')).backgroundColor")
    assert bg == "rgb(18, 28, 46)", bg
    page.screenshot(path=SHOTS + "donker_dashboard.png", full_page=True)
    page.get_by_role("button", name="Alle tickets").click()
    page.screenshot(path=SHOTS + "donker_tickets.png", full_page=True)
    page.locator("[data-ticket-row]", has_text="Printer doet het niet").get_by_role("button", name="Details & reacties").click()
    page.get_by_role("dialog").get_by_role("region", name="Checklist").wait_for()
    page.screenshot(path=SHOTS + "donker_ticket.png")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Bakkerij De Korrel").click()
    page.screenshot(path=SHOTS + "donker_klant.png", full_page=True)

    # Blijft bewaard na herladen
    page.reload()
    page.locator("aside").wait_for()
    assert is_dark()

    # Instellingen: systeem volgt het apparaat
    page.get_by_role("button", name="Instellingen").click()
    page.screenshot(path=SHOTS + "donker_instellingen.png", full_page=True)
    page.emulate_media(color_scheme="light")
    page.get_by_role("radiogroup", name="Thema").get_by_text("Zoals Windows/telefoon").click()
    assert not is_dark()
    page.emulate_media(color_scheme="dark")
    page.wait_for_timeout(200)
    assert is_dark()
    page.emulate_media(color_scheme="light")
    page.wait_for_timeout(200)
    assert not is_dark()
    page.get_by_role("radiogroup", name="Thema").get_by_text("Licht").click()
    page.emulate_media(color_scheme="dark")
    page.wait_for_timeout(200)
    assert not is_dark()

    # Lettergrootte en compact
    page.get_by_label("Lettergrootte").select_option("groot")
    assert page.evaluate("getComputedStyle(document.documentElement).fontSize") == "16px"
    page.get_by_label("Lettergrootte").select_option("normaal")
    page.get_by_text("Compacte weergave").click()
    page.get_by_role("button", name="Alle tickets").click()
    assert not page.locator("[data-ticket-row] .ticket-sub").first.is_visible()
    pad = page.evaluate("getComputedStyle(document.querySelector('.ticket-row td')).paddingTop")
    assert pad == "3.5px", pad
    page.screenshot(path=SHOTS + "compact.png", full_page=True)
    print("weergave ok, paginafouten:", errors)
browser.close(); p.stop()
