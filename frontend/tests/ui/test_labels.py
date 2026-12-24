from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    a = api(page, "POST", "/api/tickets", {"title": "Laptop besteld"})["data"]["id"]
    b = api(page, "POST", "/api/tickets", {"title": "Wifi valt weg"})["data"]["id"]
    assert api(page, "PUT", f"/api/tickets/{b}/labels", {"labels": ["Herhaalprobleem"]})["status"] == 200
    page.reload()
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Alle tickets").click()

    # Label toevoegen in het ticket (suggestie met andere hoofdletters wordt de bestaande schrijfwijze)
    page.locator("[data-ticket-row]", has_text="Laptop besteld").get_by_role("button", name="Details & reacties").click()
    dlg = page.get_by_role("dialog")
    box = dlg.get_by_label("Label toevoegen")
    box.fill("wacht op levering")
    box.press("Enter")
    dlg.get_by_role("button", name="Label wacht op levering verwijderen").wait_for()
    box.fill("herhaalprobleem")
    box.press("Enter")
    dlg.get_by_role("button", name="Label Herhaalprobleem verwijderen").wait_for()
    dlg.get_by_text("voegde label wacht op levering toe", exact=False).wait_for()
    t = [x for x in db(base)["tickets"] if x["id"] == a][0]
    assert t["labels"] == ["wacht op levering", "Herhaalprobleem"], t
    dlg.get_by_role("button", name="Label Herhaalprobleem verwijderen").click()
    page.wait_for_timeout(400)
    assert [x for x in db(base)["tickets"] if x["id"] == a][0]["labels"] == ["wacht op levering"]
    page.keyboard.press("Escape")

    # Chips in de lijst en filteren op label
    page.locator("[data-ticket-row]", has_text="Laptop besteld").get_by_text("wacht op levering").wait_for()
    page.get_by_label("Label", exact=True).select_option("Herhaalprobleem")
    page.locator("[data-ticket-row]", has_text="Wifi valt weg").wait_for()
    assert page.locator("[data-ticket-row]", has_text="Laptop besteld").count() == 0
    page.screenshot(path=SHOTS + "labels.png")
    page.get_by_role("button", name="Filters wissen (1)").click()
    page.locator("[data-ticket-row]", has_text="Laptop besteld").wait_for()

    # Zoeken vindt labels
    page.get_by_label("Zoek tickets").fill("levering")
    page.locator("[data-ticket-row]", has_text="Laptop besteld").wait_for()
    assert page.locator("[data-ticket-row]").count() == 1

assert not errors, errors
print("ok labels")
