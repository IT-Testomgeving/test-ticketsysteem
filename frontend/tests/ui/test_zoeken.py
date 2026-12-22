from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    cid = api(page, "POST", "/api/clients", {"name": "Bakkerij De Korrel", "client_number": "K-12"})["data"]["id"]
    api(page, "POST", f"/api/clients/{cid}/contacts", {"name": "Jan Smit", "phone": "0612345678"})
    for t in ["Printer doet het niet", "Wifi valt weg", "Nieuwe laptop voor Jan"]:
        api(page, "POST", "/api/tickets", {"title": t, "client_id": cid})
    page.reload()
    page.locator("article").first.wait_for()

    # Ctrl+K opent zoeken; zoeken op contactpersoon vindt de klant
    page.keyboard.press("Control+k")
    d = page.get_by_role("dialog", name="Zoeken")
    d.get_by_label("Overal zoeken").fill("jan smit")
    d.get_by_role("option").first.wait_for()
    assert "Bakkerij De Korrel" in d.get_by_role("option").first.inner_text()
    page.keyboard.press("Enter")
    page.get_by_role("heading", name="Bakkerij De Korrel").wait_for()

    # Ticketnummer
    page.keyboard.press("/")
    d.get_by_label("Overal zoeken").fill("#2")
    assert d.get_by_role("option").first.inner_text().startswith("🎫") and "#2 Wifi valt weg" in d.get_by_role("option").first.inner_text()
    page.keyboard.press("Enter")
    td = page.get_by_role("dialog").filter(has_text="Ticket #2")
    td.wait_for()

    # J/K: volgende/vorige ticket in de lijst (nieuwste eerst: 3, 2, 1)
    page.keyboard.press("j")
    page.get_by_text("Ticket #1").wait_for()
    page.keyboard.press("k")
    page.get_by_text("Ticket #2").wait_for()
    page.keyboard.press("k")
    page.get_by_text("Ticket #3").wait_for()
    # R = reageren; typen in het veld triggert geen sneltoetsen
    page.keyboard.press("r")
    page.keyboard.type("jk")
    assert page.get_by_label("Reageren").input_value() == "jk"
    page.get_by_text("Ticket #3").wait_for()
    page.get_by_label("Reageren").fill("")
    page.keyboard.press("Escape")

    # Pijltjes + pagina's
    page.keyboard.press("Control+k")
    d.get_by_label("Overal zoeken").fill("kennis")
    page.keyboard.press("Enter")
    page.get_by_role("heading", name="Kennisbank", exact=True).wait_for()
    page.keyboard.press("Control+k")
    d.get_by_label("Overal zoeken").fill("zzzz")
    d.get_by_text('Niets gevonden voor "zzzz".').wait_for()
    page.keyboard.press("Escape")
    assert page.get_by_role("dialog", name="Zoeken").count() == 0

    # G dan K / G dan D, N = nieuw ticket, ? = hulp
    page.keyboard.press("g"); page.keyboard.press("k")
    page.get_by_role("heading", name="Klanten", exact=True).wait_for()
    page.keyboard.press("g"); page.keyboard.press("d")
    page.get_by_role("heading", name="Dashboard", exact=True).wait_for()
    page.keyboard.press("n")
    page.get_by_role("heading", name="Nieuw ticket", exact=True).first.wait_for()
    page.wait_for_timeout(200)
    page.keyboard.type("Via sneltoets")
    assert page.get_by_label("Titel").input_value() == "Via sneltoets"
    page.get_by_label("Titel").press("Escape")
    page.locator("body").click(position={"x": 5, "y": 880})
    page.keyboard.press("?")
    page.get_by_role("dialog", name="Sneltoetsen").wait_for()
    page.screenshot(path=SHOTS + "sneltoetsen.png")
    page.keyboard.press("Escape")
    assert page.get_by_role("dialog", name="Sneltoetsen").count() == 0

    # Knop in de kop
    page.get_by_role("button", name="Zoeken Ctrl K").click()
    d.get_by_label("Overal zoeken").fill("printer")
    page.screenshot(path=SHOTS + "zoeken.png")
    d.get_by_role("option", name="Printer doet het niet").click()
    page.get_by_text("Ticket #1").wait_for()
    print("zoeken ok, paginafouten:", errors)
browser.close(); p.stop()
