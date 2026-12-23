from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Nieuwe klant").click()
    page.get_by_label("Naam *").fill("Garage Snel")
    page.get_by_role("button", name="Klant toevoegen").click()
    page.get_by_text('Klant "Garage Snel" toegevoegd.').wait_for()
    page.get_by_role("button", name="Bewerken", exact=True).click()
    page.get_by_label("Telefoon", exact=True).first.fill("0471 123456")
    page.get_by_role("button", name="Opslaan").click()
    page.wait_for_timeout(500)

    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Auditlog").click()
    log = page.get_by_role("region", name="Auditlog")
    row = log.locator("[data-audit-row]", has_text="gewijzigd").first
    row.get_by_text("(Telefoon)").wait_for()
    log.locator("[data-audit-row]", has_text="aangemaakt").get_by_text("Garage Snel").first.wait_for()
    row.get_by_role("button").click()
    log.get_by_role("cell", name="0471 123456", exact=True).wait_for()
    page.screenshot(path=SHOTS + "auditlog.png")

    # Filter op onderdeel
    log.get_by_label("Onderdeel").select_option("Licentie")
    log.get_by_text("Nog niets vastgelegd met deze filters.").wait_for()

    entries = db(base)["audit_log"]
    assert [e["action"] for e in entries] == ["aangemaakt", "gewijzigd"], entries

assert not errors, errors
print("ok auditlog")
