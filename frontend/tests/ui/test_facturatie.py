from harness import *
import datetime

p, browser = launch()
errors = []
today = datetime.date.today()
first = today.replace(day=1)
prev_last = first - datetime.timedelta(days=1)
month = prev_last.strftime("%Y-%m")
day = prev_last.replace(day=10).isoformat()

with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    cid = api(page, "POST", "/api/clients", {"name": "Bakkerij De Korrel"})["data"]["id"]
    r = api(page, "POST", f"/api/clients/{cid}/contracts", {"name": "Nacalculatie", "type": "Nacalculatie", "hourly_rate": 80, "start_date": "2026-01-01"})
    assert r["status"] == 201, r
    tid = api(page, "POST", "/api/tickets", {"title": "Printer", "client_id": cid})["data"]["id"]
    for minutes, billable in [(90, True), (30, False), (45, True)]:
        r = api(page, "POST", f"/api/tickets/{tid}/time", {"minutes": minutes, "work_date": day, "billable": billable, "description": "werk"})
        assert r["status"] == 201, r
    page.reload()
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Facturatie").click()
    assert page.get_by_label("Maand").input_value() == month
    row = page.locator("[data-billing-row]", has_text="Bakkerij De Korrel")
    row.get_by_text("€ 180,00").wait_for()
    row.get_by_text("2u 15m").first.wait_for()
    page.get_by_text("Nog te factureren").wait_for()

    # CSV van de maand
    with page.expect_download() as dl:
        page.get_by_role("button", name="Open regels exporteren (2)").click()
    csv = open(dl.value.path(), encoding="utf-8-sig").read()
    assert csv.splitlines()[0].startswith("Klant;Klantnummer;Datum"), csv
    assert "1,50;Uurtarief;Nacalculatie;80,00;120,00;nee" in csv, csv

    # Regels openklappen
    row.get_by_role("button", name="Bakkerij De Korrel", exact=True).click()
    page.get_by_text("#%d" % tid).first.wait_for()
    page.screenshot(path=SHOTS + "facturatie.png")

    # Markeren als gefactureerd
    row.get_by_role("button", name="Gefactureerd", exact=True).click()
    page.get_by_label("Factuurnummer").fill("F2026-014")
    page.get_by_role("button", name="Markeren als gefactureerd").click()
    page.get_by_text("Bakkerij De Korrel: 2 regels gemarkeerd als gefactureerd.").wait_for()
    page.get_by_text("zijn gefactureerd", exact=False).wait_for()
    assert all(e.get("invoice_ref") == "F2026-014" for e in db(base)["time_entries"] if e["billable"])

    # Uren op slot in het ticket
    r = api(page, "DELETE", "/api/time/%d" % db(base)["time_entries"][0]["id"])
    assert r["status"] == 409, r

    # Terugzetten
    page.get_by_label("Ook volledig gefactureerde klanten").check()
    row.get_by_role("button", name="Terugzetten").click()
    page.get_by_text("Uren van Bakkerij De Korrel teruggezet naar open.").wait_for()
    assert not any(e.get("invoiced_at") for e in db(base)["time_entries"])

assert not errors, errors
print("ok facturatie")
