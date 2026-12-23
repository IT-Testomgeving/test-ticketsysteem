from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    assert api(page, "POST", "/api/clients", {"name": "Bakkerij De Korrel"})["status"] == 201
    page.reload()
    page.get_by_role("button", name="Uitloggen").wait_for()
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Projecten").click()
    page.get_by_text("Geen lopende projecten").wait_for()

    # Sjabloon maken
    page.get_by_role("tab", name="Sjablonen (0)").click()
    page.get_by_role("button", name="Nieuw sjabloon").click()
    form = page.get_by_role("form", name="Sjabloon bewerken")
    form.get_by_label("Naam *").fill("Kantoorverhuizing")
    form.get_by_label("Budget (uren)").fill("1")
    form.get_by_label("Fasen en taken").fill("Voorbereiden\n- Netwerkplan maken\n- Internet aanvragen [Hoog]\nVerhuizen\n- Werkplekken aansluiten")
    form.get_by_role("button", name="Sjabloon opslaan").click()
    page.get_by_text('Sjabloon "Kantoorverhuizing" opgeslagen.').wait_for()
    page.get_by_text("Voorbereiden (2) › Verhuizen (1)", exact=False).wait_for()
    t = db(base)["project_templates"][0]
    assert t["phases"][0]["tasks"][1] == {"title": "Internet aanvragen", "priority": "Hoog"}, t

    # Project uit sjabloon
    page.get_by_role("tab", name="Lopend (0)").click()
    page.get_by_role("button", name="Nieuw project").click()
    form = page.get_by_role("form", name="Nieuw project")
    form.get_by_label("Naam *").fill("Verhuizing De Korrel")
    form.get_by_label("Sjabloon").select_option(label="Kantoorverhuizing (2 fasen, 3 taken)")
    form.get_by_label("Klant").select_option(label="Bakkerij De Korrel")
    form.get_by_label("Projectleider").select_option(label="Piet")
    form.get_by_role("button", name="Project aanmaken").click()
    detail = page.get_by_role("region", name="Project Verhuizing De Korrel")
    detail.wait_for()
    page.get_by_role("region", name="Fase Voorbereiden").get_by_text("Internet aanvragen").wait_for()
    assert len(db(base)["tickets"]) == 3
    assert all(t["client_id"] and t["project_id"] for t in db(base)["tickets"])

    # Taak toevoegen in een fase
    fase = page.get_by_role("region", name="Fase Verhuizen")
    fase.get_by_label("Nieuwe taak").fill("Telefonie omzetten")
    fase.get_by_role("button", name="Toevoegen").click()
    fase.get_by_text("Telefonie omzetten").wait_for()

    # Uren boeken op een taak en ticket sluiten -> voortgang en budget
    tid = [t for t in db(base)["tickets"] if t["title"] == "Netwerkplan maken"][0]["id"]
    r = api(page, "POST", f"/api/tickets/{tid}/time", {"minutes": 75, "work_date": "2026-12-22", "billable": True})
    assert r["status"] == 201, r
    r = api(page, "PATCH", f"/api/tickets/{tid}/status", {"status": "Opgelost"})
    assert r["status"] == 200, r
    page.wait_for_timeout(300)
    page.get_by_role("button", name="Alle projecten").click()
    page.get_by_role("button", name="Verhuizing De Korrel").click()
    detail.get_by_text("25%").wait_for()
    detail.get_by_role("alert").get_by_text("urenbudget is overschreden").wait_for()
    page.screenshot(path=SHOTS + "project_detail.png", full_page=True)

    # Ticket openen vanuit het project: project en fase staan erbij
    page.get_by_role("region", name="Fase Verhuizen").get_by_role("button", name="Werkplekken aansluiten", exact=False).click()
    dlg = page.get_by_role("dialog")
    assert dlg.get_by_label("Project", exact=True).input_value() != ""
    dlg.get_by_role("button", name="Project openen").click()
    detail.wait_for()

    # Lijst
    page.get_by_role("button", name="Alle projecten").click()
    row = page.locator("[data-project-row]", has_text="Verhuizing De Korrel")
    row.get_by_text("Bakkerij De Korrel · 3 open van 4").wait_for()
    page.screenshot(path=SHOTS + "projecten.png")

    # Status afgerond -> naar tabblad Afgerond
    row.get_by_role("button", name="Verhuizing De Korrel").click()
    page.get_by_label("Projectstatus").select_option("Afgerond")
    page.get_by_text("Status: Afgerond.").wait_for()
    page.get_by_role("button", name="Alle projecten").click()
    page.get_by_role("tab", name="Afgerond (1)").click()
    page.locator("[data-project-row]", has_text="Verhuizing De Korrel").wait_for()

    # Ticketlijst toont de projectnaam
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Alle tickets").click()
    page.locator("[data-ticket-row]", has_text="Telefonie omzetten").get_by_text("Verhuizing De Korrel", exact=False).wait_for()

assert not errors, errors
print("ok projecten")
