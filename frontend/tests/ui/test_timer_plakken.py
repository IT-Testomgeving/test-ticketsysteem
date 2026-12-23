from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    for t in ["Printer doet het niet", "Wifi valt weg"]:
        api(page, "POST", "/api/tickets", {"title": t})
    page.reload()
    page.get_by_role("button", name="Alle tickets").click()
    card = lambda title: page.locator("article", has_text=title)
    d = page.get_by_role("dialog")

    # Timer starten, kaart toont dat hij loopt
    card("Printer doet het niet").get_by_role("button", name="Details & reacties").click()
    tm = d.get_by_role("region", name="Timer")
    tm.get_by_role("button", name="▶ Timer starten").click()
    tm.get_by_label("Verstreken tijd").wait_for()
    page.wait_for_timeout(1500)
    assert tm.get_by_label("Verstreken tijd").inner_text().startswith("00:00:0"), tm.get_by_label("Verstreken tijd").inner_text()
    page.keyboard.press("Escape")
    card("Printer doet het niet").get_by_text("⏱ timer loopt").wait_for()

    # Op een ander ticket starten: de eerste wordt geboekt
    card("Wifi valt weg").get_by_role("button", name="Details & reacties").click()
    tm.get_by_text("Je timer loopt nu op #1; die wordt gestopt en geboekt.").wait_for()
    tm.get_by_role("button", name="▶ Timer starten").click()
    tm.get_by_label("Verstreken tijd").wait_for()
    entries = db(base)["time_entries"]
    assert len(entries) == 1 and entries[0]["ticket_id"] == 1 and entries[0]["minutes"] == 1, entries

    # Stoppen en boeken met omschrijving
    tm.get_by_role("button", name="■ Stoppen en boeken").click()
    tm.get_by_label("Wat heb je gedaan?").fill("Router herstart")
    tm.get_by_label("Factureerbaar").uncheck()
    tm.get_by_role("button", name="Boeken").click()
    tm.get_by_role("button", name="▶ Timer starten").wait_for()
    e = db(base)["time_entries"][-1]
    assert e["ticket_id"] == 2 and e["description"] == "Router herstart" and e["billable"] is False, e
    d.get_by_text("Router herstart").first.wait_for()

    # Screenshot plakken in het notitieveld
    d.get_by_label("Reageren").click()
    page.evaluate("""() => {
      const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), c => c.charCodeAt(0))
      const dt = new DataTransfer()
      dt.items.add(new File([png], 'image.png', { type: 'image/png' }))
      const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
      document.querySelector('[aria-label="Reageren"]').dispatchEvent(ev)
    }""")
    d.get_by_text("Screenshot toegevoegd als bijlage.").wait_for()
    d.get_by_text("Bijlagen (1)").wait_for()
    names = [a["file_name"] for a in db(base)["ticket_attachments"]]
    assert names[0].startswith("screenshot-") and names[0].endswith(".png"), names
    assert d.get_by_label("Reageren").input_value() == ""

    # Concept blijft bewaard na sluiten en herladen
    d.get_by_label("Reageren").fill("Halve notitie over de router")
    page.keyboard.press("Escape")
    page.reload()
    page.get_by_role("button", name="Alle tickets").click()
    card("Wifi valt weg").get_by_role("button", name="Details & reacties").click()
    assert d.get_by_label("Reageren").input_value() == "Halve notitie over de router"
    d.get_by_text("Concept van de vorige keer teruggezet.").wait_for()
    d.get_by_role("button", name="Notitie plaatsen").click()
    d.locator("li", has_text="Halve notitie over de router").first.wait_for()
    page.keyboard.press("Escape")
    card("Wifi valt weg").get_by_role("button", name="Details & reacties").click()
    assert d.get_by_label("Reageren").input_value() == ""
    # Ander ticket heeft geen concept
    page.keyboard.press("Escape")
    card("Printer doet het niet").get_by_role("button", name="Details & reacties").click()
    assert d.get_by_label("Reageren").input_value() == ""
    page.screenshot(path=SHOTS + "timer.png")
    print("timer ok, paginafouten:", errors)
browser.close(); p.stop()
