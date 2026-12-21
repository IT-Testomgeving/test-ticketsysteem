from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    page.get_by_role("button", name="Kennisbank").click()
    page.get_by_role("button", name="Nieuw artikel").click()
    page.get_by_label("Titel artikel").fill("Outlook vraagt steeds om wachtwoord")
    page.get_by_label("Categorie artikel").select_option("Software")
    page.get_by_label("Trefwoorden").fill("outlook, m365")
    page.get_by_label("Tekst artikel").fill(
        "# Oplossing\n1. Sluit Outlook\n2. Open **Referentiebeheer**\n3. Verwijder `MicrosoftOffice16`\n\n"
        "```\nrundll32.exe keymgr.dll,KRShowKeyMgr\n```\n\nZie https://support.microsoft.com\n\n<script>alert(1)</script>")
    page.get_by_role("tab", name="Voorbeeld").click()
    page.get_by_role("heading", name="Oplossing").wait_for()
    page.get_by_role("button", name="Opslaan").click()
    page.get_by_text("Artikel toegevoegd.").wait_for()
    art = page.locator("article")
    assert art.locator("ol li").count() == 3 and art.locator("strong").inner_text() == "Referentiebeheer"
    assert art.locator("pre").inner_text().startswith("rundll32.exe")
    assert art.get_by_role("link", name="https://support.microsoft.com").get_attribute("rel") == "noopener noreferrer"
    assert art.locator("script").count() == 0 and "<script>" in art.inner_text(), "geen HTML-injectie"
    page.screenshot(path=SHOTS + "kennisbank.png", full_page=True)

    # Suggestie in een ticket
    page.get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Outlook blijft om wachtwoord vragen")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Alle tickets").click()
    page.get_by_role("button", name="Details & reacties").click()
    d = page.get_by_role("dialog")
    d.get_by_text("Uit de kennisbank").wait_for()
    d.get_by_role("button", name="📘 Outlook vraagt steeds om wachtwoord").click()
    page.locator("article").get_by_role("heading", name="Outlook vraagt steeds om wachtwoord").wait_for()
    assert page.get_by_role("dialog").count() == 0
    # Zoeken
    page.get_by_label("Zoek in kennisbank").fill("keymgr")
    page.get_by_text("Artikelen (1)").wait_for()
    page.get_by_label("Zoek in kennisbank").fill("printer")
    page.get_by_text("Artikelen (0)").wait_for()
    print("kennisbank ok, paginafouten:", errors)
browser.close(); p.stop()
