from harness import *
from datetime import datetime, timedelta, timezone

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    # Beheerder: categorie toevoegen en uitschakelen
    page.get_by_role("button", name="Instellingen").click()
    page.get_by_label("Nieuwe categorie").fill("Telefonie")
    page.locator("section", has_text="Categorieën").get_by_role("button", name="Toevoegen").click()
    page.get_by_text('Categorie "Telefonie" toegevoegd.').wait_for()
    page.screenshot(path=SHOTS + "f2_instellingen.png", full_page=True)

    page.get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Telefoon doet het niet")
    page.get_by_label("Prioriteit").select_option("Kritiek")
    page.get_by_label("Categorie").select_option("Telefonie")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(600)
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Nieuwe muis")
    page.get_by_label("Prioriteit").select_option("Laag")
    page.get_by_label("Categorie").select_option("Hardware")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(600)

    d = db(base)
    assert [t["category"] for t in d["tickets"]] == ["Telefonie", "Hardware"]
    assert all(t["due_at"] for t in d["tickets"])
    # Deadline van ticket 1 in het verleden zetten -> Te laat
    past = (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat()
    patch(base, "tickets", 1, {"due_at": past})
    page.get_by_role("button", name="Dashboard").click()
    page.reload(); page.get_by_role("button", name="Uitloggen").wait_for()
    page.get_by_text("Te laat · 3 uur").wait_for()
    tile = page.get_by_role("button", name="1 Te laat")
    assert tile.is_visible()
    tile.click(); page.wait_for_timeout(300)
    assert page.get_by_text("Tickets (1)").is_visible()
    assert page.locator("[data-ticket-row]").count() == 1 and "Telefonie" in page.locator("[data-ticket-row]").inner_text()
    page.screenshot(path=SHOTS + "f2_dashboard.png")

    # Bewerken: categorie wijzigen
    page.get_by_role("button", name="2 Alle", exact=True).click()
    page.locator("[data-ticket-row]", has_text="Nieuwe muis").get_by_role("button", name="Bewerken").click()
    page.get_by_role("dialog").get_by_label("Categorie").select_option("Netwerk")
    page.get_by_role("button", name="Wijzigingen opslaan").click(); page.wait_for_timeout(600)
    assert db(base)["tickets"][1]["category"] == "Netwerk"
    page.locator("[data-ticket-row]", has_text="Nieuwe muis").get_by_role("button", name="Details & reacties").click()
    page.get_by_role("dialog").get_by_text("wijzigde de categorie van").wait_for()
    print("f2 ok, paginafouten:", errors)
browser.close(); p.stop()
