from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Monitor flikkert")
    page.get_by_label("Omschrijving").fill("Bureau 12, sinds vanochtend")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.get_by_text("Monitor flikkert").wait_for()

    page.get_by_label("Status ticket 1").select_option("In behandeling"); page.wait_for_timeout(400)
    page.get_by_role("button", name="Details & reacties").click()
    dlg = page.get_by_role("dialog")
    dlg.get_by_text("heeft het ticket aangemaakt").wait_for()
    assert dlg.get_by_text("zette de status van").is_visible()
    dlg.get_by_label("Reageren").fill("Kabel vervangen, kijk of het helpt.")
    dlg.get_by_role("button", name="Notitie plaatsen").click()
    dlg.get_by_text("Kabel vervangen, kijk of het helpt.").wait_for()
    dlg.get_by_role("radio", name="Gebeld met klant").click()
    dlg.get_by_label("Reageren").fill("Monitor is 6 jaar oud, vervangen?")
    dlg.get_by_role("button", name="Telefoongesprek vastleggen").click()
    dlg.get_by_text("Monitor is 6 jaar oud, vervangen?").wait_for()
    dlg.locator("li", has_text="Monitor is 6 jaar oud").get_by_text("Gebeld met klant").wait_for()
    page.screenshot(path=SHOTS + "f1_detail.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    assert page.get_by_role("dialog").count() == 0

    d = db(base)
    assert [c["kind"] for c in d["ticket_comments"]] == ["notitie", "gebeld"]
    assert [e["type"] for e in d["ticket_events"]] == ["created", "status"]
    print("f1 ok, paginafouten:", errors)
browser.close(); p.stop()
