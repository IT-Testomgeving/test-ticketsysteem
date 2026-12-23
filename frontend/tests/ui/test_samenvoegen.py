from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    cid = api(page, "POST", "/api/clients", {"name": "Bakkerij De Korrel"})["data"]["id"]
    a = api(page, "POST", "/api/tickets", {"title": "Printer kapot", "client_id": cid})["data"]["id"]
    api(page, "POST", "/api/tickets", {"title": "Ander ticket"})
    b = api(page, "POST", "/api/tickets", {"title": "Printer doet niks", "client_id": cid})["data"]["id"]
    api(page, "POST", f"/api/tickets/{b}/comments", {"body": "Klant belde opnieuw"})
    api(page, "POST", f"/api/tickets/{b}/time", {"work_date": "2026-12-20", "minutes": 45})
    page.reload()
    page.get_by_role("button", name="Alle tickets").click()
    page.locator("[data-ticket-row]", has_text="Printer doet niks").get_by_role("button", name="Details & reacties").click()
    d = page.get_by_role("dialog")
    m = d.get_by_role("region", name="Samenvoegen")
    m.get_by_role("button", name="Dit ticket is dubbel? Samenvoegen met een ander ticket").click()
    opts = m.get_by_label("Samenvoegen in").locator("option").all_inner_texts()
    assert opts[1] == f"#{a} Printer kapot – Bakkerij De Korrel", opts  # zelfde klant bovenaan
    m.get_by_label("Samenvoegen in").select_option(str(a))
    m.get_by_role("button", name="Samenvoegen").click()
    # Doelticket opent, met de notitie en uren van het dubbele ticket
    d.get_by_text(f"Ticket #{a}").wait_for()
    d.locator("li", has_text="Klant belde opnieuw").first.wait_for()
    d.get_by_text("hierin samen").wait_for()
    page.screenshot(path=SHOTS + "samenvoegen.png")
    page.keyboard.press("Escape")
    card = page.locator("[data-ticket-row]", has_text="Printer doet niks")
    card.get_by_text(f"dubbel van #{a}").wait_for()
    assert card.get_by_label(f"Status ticket {b}").input_value() == "Gesloten"
    card.get_by_role("button", name="Details & reacties").click()
    d.get_by_text(f"Samengevoegd in #{a} Printer kapot").first.wait_for()
    assert d.get_by_role("region", name="Samenvoegen").count() == 0  # gesloten: geen knop meer
    print("samenvoegen ok, paginafouten:", errors)
browser.close(); p.stop()
