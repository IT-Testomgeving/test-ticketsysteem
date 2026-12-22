from harness import *
import datetime, urllib.request

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    cid = api(page, "POST", "/api/clients", {"name": "Tandarts Smit", "address": "Kerkstraat 5, Utrecht"})["data"]["id"]
    api(page, "POST", "/api/tickets", {"title": "Nieuwe printer installeren", "client_id": cid})
    page.reload()

    page.get_by_role("button", name="Agenda").click()
    page.get_by_role("button", name="Bezoek plannen").click()
    f = page.get_by_role("form", name="Bezoek")
    f.get_by_label("Ticket voor bezoek").select_option(label="#1 Nieuwe printer installeren – Tandarts Smit")
    assert f.get_by_label("Locatie").input_value() == "Kerkstraat 5, Utrecht"
    today = datetime.date.today().isoformat()
    f.get_by_label("Datum bezoek").fill(today)
    f.get_by_label("Van").fill("10:00")
    f.get_by_label("Tot").fill("09:00")
    f.get_by_role("button", name="Bezoek plannen").click()
    f.get_by_text("Het einde moet na het begin liggen.").wait_for()
    f.get_by_label("Tot").fill("11:30")
    f.get_by_label("Notitie bezoek").fill("Printer staat bij de balie")
    f.get_by_role("button", name="Bezoek plannen").click()
    page.get_by_text("Bezoek gepland.").wait_for()
    card = page.get_by_role("button", name="10:00–11:30")
    card.wait_for()
    assert "Tandarts Smit" in card.inner_text()
    v = db(base)["visits"][0]
    assert v["ticket_id"] == 1 and v["client_id"] == cid and v["location"] == "Kerkstraat 5, Utrecht", v

    # Tweede bezoek tegelijk: waarschuwing
    page.get_by_role("button", name="Bezoek plannen").click()
    f = page.get_by_role("form", name="Bezoek")
    f.get_by_label("Ticket voor bezoek").select_option(value="1")
    f.get_by_label("Datum bezoek").fill(today)
    f.get_by_label("Van").fill("11:00"); f.get_by_label("Tot").fill("12:00")
    f.get_by_role("button", name="Bezoek plannen").click()
    page.get_by_text("Let op: deze collega heeft op dat moment al een ander bezoek.").wait_for()

    # Verplaatsen
    page.get_by_role("button", name="11:00–12:00").click()
    f = page.get_by_role("form", name="Bezoek")
    f.get_by_label("Van").fill("14:00"); f.get_by_label("Tot").fill("15:00")
    f.get_by_role("button", name="Opslaan").click()
    page.get_by_text("Bezoek bijgewerkt.").wait_for()
    page.get_by_role("button", name="14:00–15:00").wait_for()
    page.screenshot(path=SHOTS + "agenda.png", full_page=True)

    # Week vooruit: leeg; terug naar deze week
    page.get_by_role("button", name="Volgende week").click()
    page.wait_for_timeout(300)
    assert page.get_by_role("button", name="14:00–15:00").count() == 0
    page.get_by_role("button", name="Deze week").click()
    page.get_by_role("button", name="14:00–15:00").wait_for()

    # Ticket toont bezoeken en tijdlijn
    page.get_by_role("button", name="Ticket openen").first.click()
    d = page.get_by_role("dialog")
    b = d.get_by_role("region", name="Bezoeken")
    b.get_by_text("Bezoeken (2)").wait_for()
    d.get_by_text("plande een bezoek op").first.wait_for()
    d.get_by_text("verplaatste het bezoek naar").wait_for()
    b.locator("li", has_text="14:00").get_by_role("button", name="Wijzigen").click()
    b.get_by_role("button", name="Bezoek verwijderen").click()
    b.get_by_text("Bezoeken (1)").wait_for()
    page.keyboard.press("Escape")

    # Agendalink voor Outlook
    page.get_by_role("button", name="Agenda").click()
    cal = page.get_by_role("region", name="Agenda in Outlook")
    cal.get_by_role("button", name="Link maken").click()
    url = cal.get_by_label("Agendalink").input_value()
    assert url.startswith(base + "/api/calendar/") and url.endswith(".ics"), url
    ics = urllib.request.urlopen(url).read().decode()
    assert "BEGIN:VEVENT" in ics and "SUMMARY:Bezoek Tandarts Smit – #1 Nieuwe printer installeren" in ics, ics
    assert "LOCATION:Kerkstraat 5\\, Utrecht" in ics
    cal.get_by_role("button", name="Nieuwe link maken").click()
    try:
        urllib.request.urlopen(url); raise AssertionError("oude link werkt nog")
    except urllib.error.HTTPError as e:
        assert e.code == 404
    cal.get_by_role("button", name="Link uitzetten").click()
    cal.get_by_role("button", name="Link maken").wait_for()
    print("agenda ok, paginafouten:", errors)
browser.close(); p.stop()
