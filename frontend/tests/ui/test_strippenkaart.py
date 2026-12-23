from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Nieuwe klant").click()
    page.get_by_label("Naam *").fill("Huisarts Noord")
    page.get_by_role("button", name="Klant toevoegen").click()
    page.get_by_text('Klant "Huisarts Noord" toegevoegd.').wait_for()
    s = page.get_by_role("region", name="Strippenkaart")
    s.get_by_text("Geen strippenkaart.").wait_for()

    s.get_by_role("button", name="Uren bijkopen").click()
    s.get_by_label("Aantal uren").fill("2")
    s.get_by_label("Aankoopdatum").fill("2026-12-01")
    s.get_by_label("Prijs").fill("170")
    s.get_by_label("Notitie bundel").fill("Factuur 118")
    s.get_by_role("button", name="Toevoegen").click()
    page.get_by_text("2 uur toegevoegd aan de strippenkaart.").wait_for()
    s.get_by_text("€ 170,00").wait_for()
    page.get_by_role("button", name="Huisarts Noord").get_by_text("Strippenkaart · Saldo: 2 uur").wait_for()

    # Ticket + 2,5 uur factureerbaar -> tekort van 30 min, zichtbaar in het ticket
    page.get_by_role("button", name="Nieuw ticket voor deze klant").click()
    page.get_by_label("Titel").fill("Nieuwe pc")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Alle tickets").click()
    page.locator("[data-ticket-row]", has_text="Nieuwe pc").get_by_role("button", name="Details & reacties").click()
    d = page.get_by_role("dialog")
    d.get_by_text("Strippenkaart · Saldo: 2 uur").wait_for()
    d.get_by_placeholder("1:30").fill("2:30")
    d.get_by_role("button", name="Tijd toevoegen").click()
    d.get_by_text("Strippenkaart · Tekort: 30 min").wait_for()
    page.keyboard.press("Escape")

    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Huisarts Noord").click()
    s.get_by_text("Tekort").first.wait_for()
    s.get_by_text("2 uur 30 min").wait_for()
    page.screenshot(path=SHOTS + "strippenkaart.png", full_page=True)

    # ICT kan niet bijkopen of verwijderen
    page2 = new_page(browser, errors)
    login(page2, base, "ict")
    page2.get_by_role("button", name="Klanten").click()
    page2.get_by_role("button", name="Huisarts Noord").click()
    s2 = page2.get_by_role("region", name="Strippenkaart")
    s2.get_by_text("Tekort").first.wait_for()
    assert s2.get_by_role("button", name="Uren bijkopen").count() == 0
    assert s2.get_by_role("button", name="Verwijderen").count() == 0

    # Bundel verwijderen
    s.get_by_role("button", name="Verwijderen").click()
    page.get_by_text("Bundel verwijderd.").wait_for()
    s.get_by_text("Geen strippenkaart.").wait_for()
    print("strippenkaart ok, paginafouten:", errors)
browser.close(); p.stop()
