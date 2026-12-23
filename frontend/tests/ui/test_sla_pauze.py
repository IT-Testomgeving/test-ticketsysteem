from harness import *
from datetime import date, timedelta

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Wacht op reactie klant")
    page.locator("#nieuw-ticket").get_by_label("Prioriteit").select_option("Kritiek")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.get_by_label("Status ticket 1").wait_for()
    page.get_by_label("Status ticket 1").select_option("Wacht op klant")
    page.locator("[data-ticket-row]").get_by_text("SLA gepauzeerd").wait_for()
    assert db(base)["tickets"][0]["sla_paused_at"]

    # Beheerder voegt een vrije dag toe (volgende werkdag)
    page.get_by_role("button", name="Instellingen").click()
    page.get_by_text("Extra vrije dagen").wait_for()
    d = date.today() + timedelta(days=1)
    while d.weekday() >= 5: d += timedelta(days=1)
    page.get_by_label("Datum vrije dag").fill(d.isoformat())
    page.get_by_label("Omschrijving vrije dag").fill("Teamdag")
    page.locator("section", has_text="Extra vrije dagen").get_by_role("button", name="Toevoegen").click()
    page.get_by_text("deadline(s) bijgewerkt", exact=False).wait_for()
    page.get_by_text("Teamdag", exact=False).first.wait_for()
    page.get_by_role("button", name="Feestdagen tonen", exact=False).click()
    page.get_by_text("Eerste Kerstdag", exact=False).first.wait_for()
    page.screenshot(path=SHOTS + "sla_instellingen.png", full_page=True)
    assert len(db(base)["days_off"]) == 1
    print("sla ok, paginafouten:", errors)
browser.close(); p.stop()
