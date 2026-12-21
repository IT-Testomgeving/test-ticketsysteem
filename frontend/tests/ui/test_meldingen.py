from harness import *

p, browser = launch()
errors = []
with server() as base:
    mw = new_page(browser, errors); login(mw, base, "mw")
    mw.get_by_role("button", name="Nieuwe melding").click()
    mw.get_by_label("Titel").fill("Beamer werkt niet")
    mw.get_by_role("button", name="Ticket aanmaken").click(); mw.wait_for_timeout(600)
    # Medewerker: voorkeuren zonder 'nieuwe melding'
    mw.get_by_role("button", name="Instellingen").click()
    mw.get_by_text("E-mailmeldingen").wait_for()
    assert mw.get_by_label("Er komt een nieuwe melding binnen").count() == 0
    mw.get_by_label("De status van mijn melding verandert").uncheck()
    mw.get_by_text("Opgeslagen.").wait_for()
    assert db(base)["profiles"][2]["notify"] == {"status": False}
    # Beheerder: logboek toont 'uit' + uitleg
    a = new_page(browser, errors); login(a, base, "admin")
    a.get_by_role("button", name="Instellingen").click()
    a.get_by_text("Verzending van e-mail").wait_for()
    a.get_by_text("Uit.", exact=False).first.wait_for()
    a.get_by_text("Nieuwe melding: #1 Beamer werkt niet").first.wait_for()
    assert a.get_by_text("niet verstuurd (uit)").count() == 2
    a.screenshot(path=SHOTS + "f8_meldingen.png", full_page=True)
    # Link uit e-mail opent ticket direct
    a.goto(base + "/#ticket-1")
    a.get_by_role("dialog").get_by_text("Beamer werkt niet").wait_for()
    assert "#ticket" not in a.url
    print("f8 ok, paginafouten:", errors)
browser.close(); p.stop()
