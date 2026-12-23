from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Nieuwe klant").click()
    page.get_by_label("Naam *").fill("Tandarts Zuid")
    page.get_by_role("button", name="Klant toevoegen").click()
    page.get_by_text('Klant "Tandarts Zuid" toegevoegd.').wait_for()
    page.get_by_text("Geen contract: tickets voor deze klant").wait_for()

    # Contract toevoegen met aangepaste werktijden, dan wijzigen naar 24/7
    page.get_by_role("button", name="Contract toevoegen").click()
    f = page.get_by_role("form", name="Contract")
    f.get_by_label("Naam *").fill("Beheer 2027")
    f.get_by_label("Uurtarief").fill("85,50")
    f.get_by_label("Aangepast").check()
    f.get_by_label("Werktijd van").fill("07:00")
    f.get_by_label("Werktijd tot").fill("19:00")
    f.locator("label", has_text="za").click()
    f.get_by_label("Reactietijd Kritiek").fill("0,5")
    f.get_by_label("Oplostijd Kritiek").fill("abc")
    f.get_by_role("button", name="Contract opslaan").click()
    f.get_by_text("Ongeldige oplostijd bij Kritiek").wait_for()
    f.get_by_label("Oplostijd Kritiek").fill("2")
    f.get_by_role("button", name="Contract opslaan").click()
    page.get_by_text('Contract "Beheer 2027" toegevoegd.').wait_for()
    c = db(base)["client_contracts"][0]
    assert c["hourly_rate"] == 85.5 and c["work_start"] == 420 and c["work_end"] == 1140, c
    assert c["work_days"] == [1, 2, 3, 4, 5, 6], c
    assert c["response_minutes"] == {"Kritiek": 30} and c["resolve_minutes"] == {"Kritiek": 120}, c
    item = page.locator("li", has_text="Beheer 2027")
    item.get_by_text("Actief").wait_for()
    item.get_by_text("ma, di, wo, do, vr, za 07:00-19:00, feestdagen vrij").wait_for()
    item.get_by_text("€ 85,50 per uur").wait_for()
    item.get_by_text("30 min").wait_for()

    item.get_by_role("button", name="Bewerken").click()
    f = page.get_by_role("form", name="Contract")
    assert f.get_by_label("Werktijd van").input_value() == "07:00"
    assert f.get_by_label("Reactietijd Kritiek").input_value() == "0.5"
    f.get_by_label("24/7").check()
    f.get_by_role("button", name="Opslaan").click()
    page.get_by_text("Contract bijgewerkt.").wait_for()
    page.locator("li", has_text="Beheer 2027").get_by_text("Werktijden: 24/7").wait_for()
    page.get_by_role("button", name="Tandarts Zuid").get_by_text("Beheercontract").wait_for()

    # Ticket voor deze klant: contract en reactietijd zichtbaar
    page.get_by_role("button", name="Nieuw ticket voor deze klant").click()
    page.get_by_label("Titel").fill("Server plat")
    page.get_by_label("Prioriteit").select_option("Kritiek")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(600)
    t = db(base)["tickets"][0]
    assert t["contract_id"] == c["id"] and t["response_due_at"], t
    page.get_by_role("button", name="Alle tickets").click()
    page.locator("[data-ticket-row]", has_text="Server plat").get_by_role("button", name="Details & reacties").click()
    d = page.get_by_role("dialog")
    d.get_by_text("Contract:").wait_for()
    d.get_by_text("Beheer 2027", exact=True).wait_for()
    d.get_by_text("Eerste reactie").wait_for()
    d.get_by_label("Reageren").fill("Klant gebeld, we kijken ernaar")
    d.get_by_role("button", name="Notitie plaatsen").click()
    d.get_by_text("op tijd", exact=True).wait_for()
    page.screenshot(path=SHOTS + "contract_ticket.png")
    page.keyboard.press("Escape")

    # Reactie te laat: badge op de kaart
    patch(base, "tickets", insert=[{"id": 50, "title": "Te laat", "description": "", "priority": "Kritiek", "status": "Open",
        "client_id": 1, "contract_id": c["id"], "response_due_at": "2026-01-01T09:00:00Z", "first_response_at": None,
        "due_at": "2099-01-01T09:00:00Z", "created_at": "2026-01-01T08:00:00Z", "updated_at": "2026-01-01T08:00:00Z"}])
    page.reload()
    page.get_by_role("button", name="Alle tickets").click()
    page.locator("[data-ticket-row]", has_text="Te laat").get_by_text("Reactie te laat").first.wait_for()

    # ICT ziet contracten maar kan ze niet beheren
    page2 = new_page(browser, errors)
    login(page2, base, "ict")
    page2.get_by_role("button", name="Klanten").click()
    page2.get_by_role("button", name="Tandarts Zuid").click()
    page2.locator("li", has_text="Beheer 2027").wait_for()
    assert page2.get_by_role("button", name="Contract toevoegen").count() == 0
    assert page2.locator("li", has_text="Beheer 2027").get_by_role("button", name="Bewerken").count() == 0

    # Verwijderen
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Tandarts Zuid").click()
    page.locator("li", has_text="Beheer 2027").get_by_role("button", name="Verwijderen").click()
    page.get_by_text('Contract "Beheer 2027" verwijderd.').wait_for()
    page.screenshot(path=SHOTS + "contracten.png", full_page=True)
    print("contracten ok, paginafouten:", errors)
browser.close(); p.stop()
