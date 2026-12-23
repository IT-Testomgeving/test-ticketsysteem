from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    for title in ["Mailserver down", "Outlook start niet"]:
        page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
        page.get_by_label("Titel").fill(title)
        page.get_by_role("button", name="Ticket aanmaken").click()
        page.locator("[data-ticket-row]", has_text=title).wait_for()
    page.locator("[data-ticket-row]", has_text="Outlook start niet").get_by_role("button", name="Details & reacties").click()
    d = page.get_by_role("dialog")
    d.get_by_role("radio", name="Dit ticket is een dubbel").click()
    d.get_by_label("Zoek ticket om te koppelen").fill("mailserver")
    d.get_by_label("Ticket om te koppelen", exact=True).select_option(label="#1 Mailserver down")
    assert d.get_by_label("Dit ticket meteen sluiten").is_checked()
    d.locator("section", has_text="Gekoppelde tickets").get_by_role("button", name="Koppelen").click()
    d.get_by_text("Dit ticket is dubbel van").wait_for()
    d.get_by_text("markeerde dit ticket als dubbel van").wait_for()
    page.screenshot(path=SHOTS + "koppelingen.png")
    page.keyboard.press("Escape")
    art = page.locator("[data-ticket-row]", has_text="Outlook start niet")
    art.get_by_role("button", name="dubbel van #1").wait_for()
    assert art.get_by_label("Status ticket 2").input_value() == "Gesloten"
    # Doorklikken naar het origineel
    art.get_by_role("button", name="dubbel van #1").click()
    page.get_by_role("dialog").get_by_text("Dubbel van dit ticket:").wait_for()
    page.get_by_role("dialog").get_by_role("button", name="#2 Outlook start niet").click()
    page.get_by_role("dialog").get_by_role("heading", name="Outlook start niet").wait_for()
    print("koppelingen ok, paginafouten:", errors)
browser.close(); p.stop()
