from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    cid = api(page, "POST", "/api/clients", {"name": "Tandarts Wit"})["data"]["id"]
    api(page, "POST", "/api/clients", {"name": "Garage Snel"})
    tid = api(page, "POST", "/api/tickets", {"title": "Server plat", "client_id": cid, "priority": "Kritiek"})["data"]["id"]
    page.reload()
    page.get_by_role("button", name="Uitloggen").wait_for()

    att = page.get_by_role("region", name="Klanten die aandacht nodig hebben")
    att.get_by_text("1 kritiek ticket open").wait_for()
    att.get_by_text("Risico", exact=True).wait_for()
    assert att.get_by_text("Garage Snel").count() == 0
    page.screenshot(path=SHOTS + "klantgezondheid_dashboard.png")
    att.get_by_role("button", name="Tandarts Wit").click()

    panel = page.get_by_role("group", name="Klantgezondheid")
    panel.get_by_text("1 kritiek ticket open").wait_for()
    panel.get_by_text("Geen actief contract").wait_for()

    # Ticket oplossen -> risico weg, alleen aandacht (geen contract)
    assert api(page, "PATCH", f"/api/tickets/{tid}/status", {"status": "Opgelost"})["status"] == 200
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Dashboard").click()
    att.get_by_text("Aandacht", exact=True).wait_for()
    assert att.get_by_text("kritiek").count() == 0

assert not errors, errors
print("ok klantgezondheid")
