from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Nieuwe klant").click()
    page.get_by_label("Naam *").fill("Bakkerij De Korrel")
    page.get_by_label("Klantnummer").fill("K-001")
    page.get_by_label("Telefoon").fill("010 123 4567")
    page.get_by_role("button", name="Klant toevoegen").click()
    page.get_by_text('Klant "Bakkerij De Korrel" toegevoegd.').wait_for()
    page.get_by_label("Naam nieuwe contactpersoon").fill("Jan de Bakker")
    page.get_by_label("Functie nieuwe contactpersoon").fill("Eigenaar")
    page.get_by_label("Telefoon nieuwe contactpersoon").fill("06 1234 5678")
    page.get_by_role("button", name="Contactpersoon toevoegen").click()
    page.get_by_text("Contactpersoon Jan de Bakker toegevoegd.").wait_for()
    assert page.get_by_role("link", name="06 1234 5678").get_attribute("href") == "tel:0612345678"

    # Ticket voor deze klant
    page.get_by_role("button", name="Nieuw ticket voor deze klant").click()
    assert page.get_by_label("Klant", exact=True).input_value() != ""
    page.get_by_label("Contactpersoon").select_option(label="Jan de Bakker – Eigenaar")
    page.get_by_label("Titel").fill("Kassa start niet op")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(600)
    t = db(base)["tickets"][0]
    assert t["client_id"] == 1 and t["contact_id"] == 1, t

    # Kaart toont klant, zoeken op klantnaam werkt
    page.get_by_role("button", name="Alle tickets").click()
    page.locator("[data-ticket-row]").get_by_text("Bakkerij De Korrel").wait_for()
    page.get_by_label("Zoek tickets").fill("korrel")
    page.get_by_text("Tickets (1)").wait_for()
    page.get_by_label("Zoek tickets").fill("")
    page.get_by_label("Klant", exact=True).select_option("__geen__")
    page.get_by_text("Tickets (0)").wait_for()
    page.get_by_role("button", name="Filters wissen (1)").click()

    # Detail: klant + bellen, telefoongesprek vastleggen
    page.get_by_role("button", name="Details & reacties").click()
    d = page.get_by_role("dialog")
    d.get_by_text("Jan de Bakker (Eigenaar)").wait_for()
    d.get_by_role("radio", name="Gebeld met klant").click()
    d.get_by_label("Reageren").fill("Kassa herstart, werkt weer")
    d.get_by_role("button", name="Telefoongesprek vastleggen").click()
    d.locator("li", has_text="Kassa herstart").get_by_text("Gebeld met klant").wait_for()
    page.screenshot(path=SHOTS + "klant_detail.png")
    page.keyboard.press("Escape")

    # Klantpagina toont ticket
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Bakkerij De Korrel").click()
    page.get_by_text("Tickets (1, waarvan 1 open)").wait_for()
    page.screenshot(path=SHOTS + "klanten.png", full_page=True)

    # Export bevat klant
    page.get_by_role("button", name="Alle tickets").click()
    with page.expect_download() as dl:
        page.get_by_role("button", name="Exporteren (1)").click()
    content = open(dl.value.path(), encoding="utf-8-sig").read()
    assert "Klant;Contactpersoon" in content.splitlines()[0] and "Bakkerij De Korrel;Jan de Bakker" in content
    print("klanten ok, paginafouten:", errors)
browser.close(); p.stop()
