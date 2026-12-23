from harness import *
import csv, io

p, browser = launch()
errors = []
with server() as base:
    ICT = "22222222-2222-2222-2222-222222222222"
    rows = []
    specs = [("Printer vast", "Laag", "Printer", ICT), ("VPN valt weg", "Kritiek", "Netwerk", None),
             ("Nieuwe laptop", "Normaal", "Hardware", ICT), ("Wachtwoord vergeten", "Hoog", "Account & toegang", None),
             ("=1+1 formule", "Normaal", None, None)]
    for i, (t, pr, cat, who) in enumerate(specs, start=1):
        rows.append({"id": i, "title": t, "description": "", "status": "Open", "priority": pr, "category": cat,
                     "assigned_to": who, "created_by": ICT, "created_at": f"2026-12-1{i}T09:00:00+00:00",
                     "due_at": None, "resolved_at": None, "updated_at": None, "updated_by": None})
    patch(base, "tickets", insert=rows)

    page = new_page(browser, errors)
    page.context.set_default_timeout(8000)
    login(page, base, "ict")
    # Mijn tickets
    page.get_by_text("Tickets (5)").wait_for()
    nav = page.get_by_role("button", name="Mijn tickets")
    assert "2" in nav.inner_text(), nav.inner_text()
    nav.click()
    page.get_by_text("Tickets (2)").wait_for()
    # Alle tickets + filters
    page.get_by_role("button", name="Alle tickets").click()
    page.get_by_text("Tickets (5)").wait_for()
    page.get_by_label("Prioriteit", exact=True).select_option("Kritiek")
    page.get_by_text("Tickets (1)").wait_for()
    page.get_by_role("button", name="Filters wissen (1)").click()
    page.get_by_label("Categorie", exact=True).select_option("__geen__")
    page.get_by_text("Tickets (1)").wait_for()
    page.get_by_role("button", name="Filters wissen (1)").click()
    page.get_by_label("Weergave", exact=True).select_option("niemand")
    page.get_by_text("Tickets (3)").wait_for()
    page.get_by_role("button", name="Filters wissen (1)").click()
    page.get_by_label("Sorteren").select_option("prioriteit")
    titles = page.locator("[data-ticket-row] .ticket-title").all_inner_texts()
    assert titles[0] == "VPN valt weg" and titles[-1] == "Printer vast", titles

    # Export
    with page.expect_download() as dl:
        page.get_by_role("button", name="Exporteren (5)").click()
    content = open(dl.value.path(), encoding="utf-8-sig").read()
    data = list(csv.reader(io.StringIO(content), delimiter=";"))
    assert data[0][:4] == ["Nummer", "Titel", "Klant", "Contactpersoon"] and len(data) == 6, data[:2]
    assert any(r[1] == "'=1+1 formule" for r in data[1:]), "formule onschadelijk"
    assert dl.value.suggested_filename.startswith("tickets-")

    # Bulk: twee selecteren, status + toewijzen
    page.get_by_label("Selecteer ticket 2").check()
    page.get_by_label("Selecteer ticket 4").check()
    bar = page.get_by_role("region", name="Bulkacties")
    assert bar.get_by_text("2 geselecteerd").is_visible()
    page.screenshot(path=SHOTS + "f3_bulk.png")
    bar.get_by_label("Status voor selectie").select_option("In behandeling")
    bar.get_by_role("button", name="Toepassen").click()
    page.get_by_text("Status \"In behandeling\": 2 tickets bijgewerkt.").wait_for()
    d = db(base)
    assert [t["status"] for t in d["tickets"] if t["id"] in (2, 4)] == ["In behandeling"] * 2
    page.get_by_label("Alles selecteren (5)").check()
    page.get_by_role("region", name="Bulkacties").get_by_label("Toewijzen voor selectie").select_option(ICT)
    page.get_by_role("region", name="Bulkacties").get_by_role("button", name="Toewijzen").click()
    page.get_by_text("Toegewezen aan Piet: 5 tickets bijgewerkt.").wait_for()
    assert all(t["assigned_to"] == ICT for t in db(base)["tickets"])
    assert "5" in page.get_by_role("button", name="Mijn tickets").inner_text()
    # Bulk verwijderen (dialog wordt geaccepteerd)
    page.get_by_label("Selecteer ticket 5").check()
    page.get_by_role("region", name="Bulkacties").get_by_role("button", name="Verwijderen").click()
    page.get_by_role("status", name="Ongedaan maken").get_by_text("1 ticket verwijderd").wait_for()
    assert len(db(base)["tickets"]) == 5  # pas na 10 seconden echt weg
    page.wait_for_timeout(10800)
    assert len(db(base)["tickets"]) == 4
    assert len([e for e in db(base)["ticket_events"] if e["type"] == "assigned_to"]) == 3  # 2 waren al Piet
    print("f3 ok, paginafouten:", errors)
browser.close(); p.stop()
