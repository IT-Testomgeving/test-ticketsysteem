from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    for t, pr in [("Printer doet het niet", "Kritiek"), ("Wifi valt weg", "Normaal"), ("Nieuwe laptop", "Laag")]:
        api(page, "POST", "/api/tickets", {"title": t, "priority": pr})
    # Oud gesloten ticket (ingeklapt) en recent opgelost ticket
    patch(base, "tickets", insert=[
        {"id": 50, "title": "Oud gesloten", "description": "", "priority": "Laag", "status": "Gesloten", "created_at": "2026-01-01T08:00:00Z", "updated_at": "2026-01-02T08:00:00Z"},
    ])
    page.reload()
    ticket = lambda tid: next(t for t in db(base)["tickets"] if t["id"] == tid)

    page.get_by_role("button", name="Bord", exact=True).first.click()
    page.get_by_role("heading", name="Bord", exact=True).wait_for()
    open_col = page.get_by_role("group", name="Open", exact=True)
    open_col.get_by_text("Printer doet het niet").wait_for()
    assert open_col.get_by_role("article").count() == 3
    closed = page.get_by_role("group", name="Gesloten", exact=True)
    assert closed.get_by_text("Oud gesloten").count() == 0
    closed.get_by_role("button", name="Ouder dan 7 dagen tonen (1)").click()
    closed.get_by_text("Oud gesloten").wait_for()

    # Slepen naar In behandeling
    page.get_by_role("article", name="Ticket 1").drag_to(page.get_by_role("group", name="In behandeling", exact=True))
    page.get_by_role("status", name="Ongedaan maken").get_by_text("#1 → In behandeling").wait_for()
    assert ticket(1)["status"] == "In behandeling"
    page.get_by_role("group", name="In behandeling", exact=True).get_by_text("Printer doet het niet").wait_for()
    page.get_by_role("status", name="Ongedaan maken").get_by_role("button").click()
    page.wait_for_timeout(600)
    assert ticket(1)["status"] == "Open"

    # Zonder muis: keuzelijst op de kaart
    page.get_by_label("Verplaats ticket 2").select_option("Wacht op klant")
    page.get_by_role("group", name="Wacht op klant", exact=True).get_by_text("Wifi valt weg").wait_for()
    assert ticket(2)["status"] == "Wacht op klant"

    # Rijen per collega: slepen naar Piet zet status én toewijzing
    page.get_by_label("Rijen per collega").check()
    page.get_by_role("article", name="Ticket 3").drag_to(page.get_by_role("group", name="In behandeling, Piet"))
    page.wait_for_timeout(700)
    assert ticket(3)["status"] == "In behandeling" and ticket(3)["assigned_to"], ticket(3)
    page.get_by_role("group", name="In behandeling, Piet").get_by_text("Nieuwe laptop").wait_for()
    page.screenshot(path=SHOTS + "bord.png")

    # Kaart openen
    page.get_by_role("article", name="Ticket 3").get_by_role("button", name="Nieuwe laptop").click()
    page.get_by_role("dialog").get_by_text("Ticket #3").wait_for()
    page.keyboard.press("Escape")

    # Wisselknop op Alle tickets wordt onthouden
    page.get_by_role("button", name="Alle tickets").click()
    page.get_by_role("group", name="Weergave lijst of bord").get_by_role("button", name="Bord").click()
    page.get_by_role("group", name="Open", exact=True).wait_for()
    page.reload()
    page.get_by_role("button", name="Alle tickets").click()
    page.get_by_role("group", name="Open", exact=True).wait_for()
    page.get_by_role("group", name="Weergave lijst of bord").get_by_role("button", name="Lijst").click()
    page.get_by_text("Alles selecteren").wait_for()
    page.emulate_media(color_scheme="dark")
    print("bord ok, paginafouten:", errors)
browser.close(); p.stop()
