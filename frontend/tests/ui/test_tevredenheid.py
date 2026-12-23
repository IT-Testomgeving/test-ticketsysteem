from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Wifi valt weg")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.get_by_label("Status ticket 1").wait_for()
    page.get_by_label("Status ticket 1").select_option("Opgelost")
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Details & reacties").click()
    d = page.get_by_role("dialog")
    d.get_by_text("Hoe reageerde de klant op de oplossing?").wait_for()
    d.get_by_role("radio", name="Niet tevreden").click()
    d.get_by_label("Opmerking van de klant").fill("Valt nog steeds weg in de kantine")
    assert d.get_by_label("Ticket heropenen").is_checked()
    d.get_by_role("button", name="Vastleggen").click()
    page.locator("[data-ticket-row]").get_by_title("Klant niet tevreden").wait_for()
    t = db(base)["tickets"][0]
    assert t["satisfaction"] == "negatief" and t["status"] == "Open", t
    d.get_by_text("legde klanttevredenheid vast").wait_for()
    # Tevredenheidsblok verdwijnt bij een open ticket
    assert d.get_by_role("heading", name="Klanttevredenheid").count() == 0
    page.keyboard.press("Escape")
    # Opnieuw oplossen, nu tevreden
    page.get_by_label("Status ticket 1").select_option("Opgelost")
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Details & reacties").click()
    d.get_by_text("Klant is niet tevreden").wait_for()
    d.get_by_role("button", name="Wijzigen").click()
    d.get_by_role("radio", name="Tevreden", exact=True).click()
    d.get_by_role("button", name="Vastleggen").click()
    d.get_by_text("Klant is tevreden").wait_for()
    page.screenshot(path=SHOTS + "tevredenheid.png")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Statistieken").click()
    page.get_by_text("Klant tevreden").wait_for()
    page.get_by_text("1 van 1 beoordeeld").wait_for()
    print("tevredenheid ok, paginafouten:", errors)
browser.close(); p.stop()
