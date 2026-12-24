from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    r = api(page, "POST", "/api/kb", {"title": "Outlook vraagt steeds om wachtwoord", "body": "Credential manager leegmaken en profiel herstellen.", "tags": "outlook, mail"})
    assert r["status"] == 201, r
    art = r["data"]["id"]
    page.reload()
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Printer")
    assert page.get_by_role("complementary", name="Misschien helpt dit").count() == 0
    page.get_by_label("Titel").fill("Outlook blijft om wachtwoord vragen")
    tip = page.get_by_role("complementary", name="Misschien helpt dit")
    tip.get_by_role("button", name="Outlook vraagt steeds om wachtwoord").wait_for()
    page.screenshot(path=SHOTS + "kb_suggesties.png")
    with page.context.expect_page() as new:
        tip.get_by_role("button", name="Outlook vraagt steeds om wachtwoord").click()
    other = new.value
    other.get_by_role("heading", name="Outlook vraagt steeds om wachtwoord").first.wait_for()
    assert page.get_by_label("Titel").input_value() == "Outlook blijft om wachtwoord vragen"

assert not errors, errors
print("ok kennisbank-suggesties")
