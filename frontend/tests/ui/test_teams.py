from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    page.get_by_role("button", name="Instellingen").click()
    t = page.get_by_role("region", name="Microsoft Teams")
    t.get_by_text("Teams is gekoppeld.").wait_for()
    t.get_by_role("button", name="Testbericht sturen").click()
    t.get_by_text("Testbericht verstuurd naar Teams.").wait_for()
    t.get_by_role("button", name="Samenvatting nu sturen").click()
    t.get_by_text("Ochtendsamenvatting verstuurd naar Teams.").wait_for()
    sent = log(base)["teams"]
    titles = [m["attachments"][0]["content"]["body"][0]["text"] for m in sent]
    assert titles[0] == "✅ Testbericht van het ticketsysteem", titles
    assert titles[1].startswith("☀️ Goedemorgen! Overzicht voor"), titles

    # Kritiek ticket via het formulier -> bericht
    page.get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Server ligt eruit")
    page.get_by_label("Prioriteit").select_option("Kritiek")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(700)
    titles = [m["attachments"][0]["content"]["body"][0]["text"] for m in log(base)["teams"]]
    assert titles[-1] == "🚨 Nieuw kritiek ticket: #1 Server ligt eruit", titles
    page.get_by_role("button", name="Instellingen").click()
    page.screenshot(path=SHOTS + "teams.png", full_page=True)

    # ICT ziet het Teams-blok niet
    page2 = new_page(browser, errors)
    login(page2, base, "ict")
    page2.get_by_role("button", name="Instellingen").click()
    page2.get_by_role("region", name="Sjablonen").wait_for()
    assert page2.get_by_role("region", name="Microsoft Teams").count() == 0
    print("teams ok, paginafouten:", errors)
browser.close(); p.stop()
