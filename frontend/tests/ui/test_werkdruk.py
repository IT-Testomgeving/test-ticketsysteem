from harness import *
import datetime

p, browser = launch()
errors = []
today = datetime.date.today()
monday = today - datetime.timedelta(days=today.weekday())

with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    tid = api(page, "POST", "/api/tickets", {"title": "Server traag", "priority": "Kritiek"})["data"]["id"]
    me = [u for u in db(base)["profiles"] if u["email"] == "piet@ictmyday.nl"][0]["id"]
    assert api(page, "PATCH", f"/api/tickets/{tid}/assign", {"assigned_to": me})["status"] == 200
    assert api(page, "POST", f"/api/tickets/{tid}/time", {"minutes": 150, "work_date": monday.isoformat(), "billable": True})["status"] == 201
    page.reload()
    page.get_by_role("button", name="Uitloggen").wait_for()

    # Compact op het dashboard
    summary = page.get_by_role("region", name="Werkdruk deze week")
    summary.get_by_role("row", name="Piet", exact=False).get_by_text("2u 30m").wait_for()
    summary.get_by_role("button", name="Volledig overzicht").click()

    # Volledige pagina
    row = page.locator("[data-workload-row]", has_text="Piet")
    row.get_by_text("2u 30m").first.wait_for()

    # Eigen afwezigheid invullen
    sec = page.get_by_role("region", name="Afwezigheid")
    sec.get_by_text("Niemand is de komende 60 dagen afwezig.").wait_for()
    sec.get_by_role("button", name="Afwezigheid toevoegen").click()
    form = sec.get_by_role("form", name="Afwezigheid toevoegen")
    assert form.get_by_label("Collega").count() == 0  # ICT kiest geen collega
    form.get_by_label("Van").fill(today.isoformat())
    form.get_by_label("Tot en met").fill((today + datetime.timedelta(days=1)).isoformat())
    form.get_by_label("Soort").select_option("Cursus")
    form.get_by_label("Notitie").fill("Microsoft 365 training")
    form.get_by_role("button", name="Toevoegen").click()
    sec.get_by_text("Afwezigheid opgeslagen.").wait_for()
    sec.get_by_text("Microsoft 365 training").wait_for()
    row.get_by_text("cursus", exact=False).wait_for()
    page.screenshot(path=SHOTS + "werkdruk.png", full_page=True)
    a = db(base)["user_absences"][0]
    assert a["user_id"] == me and a["kind"] == "Cursus", a

    # In de agenda
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Agenda").click()
    page.get_by_text("Piet · cursus").first.wait_for()

    # Verwijderen
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Werkdruk").click()
    sec.get_by_role("button", name="verwijderen", exact=False).click()
    sec.get_by_text("Afwezigheid verwijderd.").wait_for()
    assert db(base)["user_absences"] == []

assert not errors, errors
print("ok werkdruk")
