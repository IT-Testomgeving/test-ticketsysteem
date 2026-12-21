from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    page.get_by_role("button", name="Terugkerend").click()
    page.get_by_role("button", name="Nieuwe taak").click()
    page.get_by_label("Titel van het ticket *").fill("Back-up NAS controleren")
    page.get_by_label("Hoe vaak").select_option("maandelijks")
    page.get_by_label("Dag van de maand").fill("31")
    page.get_by_label("Prioriteit (taak)").select_option("Hoog")
    page.get_by_role("button", name="Opslaan").click()
    page.get_by_text("Taak toegevoegd; eerste keer op", exact=False).wait_for()
    page.get_by_text("Elke maand op de 31e").wait_for()
    page.get_by_role("button", name="Nu uitvoeren").first.click()
    page.get_by_role("dialog").get_by_role("heading", name="Back-up NAS controleren").wait_for()
    page.get_by_role("dialog").get_by_text("maakte dit ticket aan als terugkerende taak").wait_for()
    page.keyboard.press("Escape")
    page.screenshot(path=SHOTS + "terugkerend.png", full_page=True)
    # Dagelijkse taak in Instellingen
    page.get_by_role("button", name="Instellingen").click()
    page.get_by_text("Nog niet automatisch.").wait_for()
    page.locator("section", has_text="Dagelijkse taak").get_by_role("button", name="Nu uitvoeren").click()
    page.get_by_text("Dagelijkse taak uitgevoerd.").wait_for()
    page.get_by_text("Terugkerende taken").first.wait_for()
    print("terugkerend ok, paginafouten:", errors)
browser.close(); p.stop()
