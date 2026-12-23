from harness import *
import json

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Testticket voor export")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Instellingen").click()
    page.get_by_text("Back-up naar GitHub nog niet ingesteld.").wait_for()
    with page.expect_download() as dl:
        page.get_by_role("button", name="Volledige export downloaden").click()
    assert dl.value.suggested_filename.startswith("ticketsysteem-")
    data = json.load(open(dl.value.path()))
    assert data["data"]["tickets"][0]["title"] == "Testticket voor export"
    page.locator("section", has_text="Dagelijkse taak").get_by_role("button", name="Nu uitvoeren").click()
    page.get_by_text("Niet ingesteld (BACKUP_GITHUB_REPO en BACKUP_GITHUB_TOKEN)").wait_for()
    page.screenshot(path=SHOTS + "backup.png", full_page=True)
    print("backup ok, paginafouten:", errors)
browser.close(); p.stop()
