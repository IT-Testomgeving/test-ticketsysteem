from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    cid = api(page, "POST", "/api/clients", {"name": "Bakkerij De Korrel"})["data"]["id"]
    for t in ["Printer doet het niet", "Wifi valt weg", "Nieuwe laptop", "Mail werkt niet"]:
        api(page, "POST", "/api/tickets", {"title": t, "client_id": cid})
    page.reload()
    page.get_by_role("button", name="Alle tickets").click()
    card = lambda title: page.locator("[data-ticket-row]", has_text=title)
    toast = page.get_by_role("status", name="Ongedaan maken")
    ticket = lambda tid: next(t for t in db(base)["tickets"] if t["id"] == tid)

    # Pak op + ongedaan maken
    card("Printer doet het niet").get_by_role("button", name="Pak op").click()
    toast.get_by_text("#1 opgepakt").wait_for()
    assert ticket(1)["assigned_to"] and ticket(1)["status"] == "In behandeling"
    assert card("Printer doet het niet").get_by_role("button", name="Pak op").count() == 0
    toast.get_by_role("button", name="Ongedaan maken").click()
    page.get_by_text("Ongedaan gemaakt.").wait_for()
    assert ticket(1)["assigned_to"] is None and ticket(1)["status"] == "Open", ticket(1)

    # Status wijzigen + ongedaan maken
    card("Wifi valt weg").get_by_label("Status ticket 2").select_option("Wacht op klant")
    toast.get_by_text("#2 → Wacht op klant").wait_for()
    toast.get_by_role("button", name="Ongedaan maken").click()
    page.wait_for_timeout(500)
    assert ticket(2)["status"] == "Open"

    # Toewijzen: na 10 seconden verdwijnt de melding en blijft de wijziging
    card("Wifi valt weg").get_by_label("Toegewezen aan, ticket 2").select_option(label="Piet")
    toast.wait_for()
    page.wait_for_timeout(10800)
    assert toast.count() == 0
    assert ticket(2)["assigned_to"]

    # Verwijderen: pas na 10 seconden; ongedaan maken houdt het ticket
    card("Nieuwe laptop").get_by_role("button", name="Verwijderen").click()
    toast.get_by_text("Ticket #3 verwijderd").wait_for()
    card("Nieuwe laptop").wait_for(state="detached")
    assert any(t["id"] == 3 for t in db(base)["tickets"])
    toast.get_by_role("button", name="Ongedaan maken").click()
    card("Nieuwe laptop").wait_for()
    card("Mail werkt niet").get_by_role("button", name="Verwijderen").click()
    toast.wait_for()
    page.wait_for_timeout(11000)
    assert not any(t["id"] == 4 for t in db(base)["tickets"])
    assert any(t["id"] == 3 for t in db(base)["tickets"])

    # Bulk status + ongedaan maken
    page.get_by_label("Selecteer ticket 1").check()
    page.get_by_label("Selecteer ticket 3").check()
    page.get_by_label("Status voor selectie").select_option("Opgelost")
    page.get_by_role("region", name="Bulkacties").get_by_role("button", name="Toepassen").first.click()
    toast.get_by_text('Status "Opgelost": 2 tickets').wait_for()
    assert ticket(1)["status"] == "Opgelost" and ticket(3)["status"] == "Opgelost"
    toast.get_by_role("button", name="Ongedaan maken").click()
    page.wait_for_timeout(800)
    assert ticket(1)["status"] == "Open" and ticket(3)["status"] == "Open"

    # Vastpinnen en recent bekeken op het dashboard
    card("Wifi valt weg").get_by_role("button", name="Ticket 2 vastpinnen").click()
    card("Printer doet het niet").get_by_role("button", name="Details & reacties").click()
    page.get_by_role("dialog").get_by_role("region", name="Checklist").wait_for()
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Bakkerij De Korrel").click()
    page.get_by_role("button", name="Dashboard").click()
    pinned = page.get_by_role("region", name="Vastgepind")
    pinned.get_by_text("Wifi valt weg").wait_for()
    recent = page.get_by_role("region", name="Recent bekeken")
    items = recent.locator("li").all_inner_texts()
    assert "Bakkerij De Korrel" in items[0] and "#1 Printer doet het niet" in items[1], items
    page.screenshot(path=SHOTS + "snelwerken.png")
    page.reload()
    pinned.get_by_text("Wifi valt weg").wait_for()
    pinned.get_by_role("button", name="Ticket 2 losmaken").click()
    assert pinned.locator("li").count() == 0
    recent.get_by_text("#1 Printer doet het niet").click()
    page.get_by_role("dialog").get_by_text("Ticket #1").wait_for()
    print("snelwerken ok, paginafouten:", errors)
browser.close(); p.stop()
