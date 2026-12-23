from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Nieuwe klant").click()
    page.get_by_label("Naam *").fill("Tandarts Wit")
    page.get_by_role("button", name="Klant toevoegen").click()
    page.get_by_text('Klant "Tandarts Wit" toegevoegd.').wait_for()

    doc = page.get_by_role("region", name="IT-documentatie")
    doc.get_by_text("Nog niets vastgelegd").wait_for()

    # Vaste gegevens
    doc.get_by_role("button", name="Gegevens bewerken").click()
    doc.get_by_label("Internetprovider").fill("KPN Zakelijk")
    doc.get_by_label("IP-reeks").fill("192.168.20.0/24")
    doc.get_by_label("Wifi-netwerk").fill("Wit-Praktijk, ww: tanden123")
    doc.get_by_role("button", name="Opslaan").click()
    doc.get_by_role("alert").get_by_text("lijkt erop dat hier een wachtwoord staat", exact=False).wait_for()
    doc.get_by_label("Wifi-netwerk").fill("Wit-Praktijk")
    doc.get_by_label("Mailomgeving").fill("Microsoft 365")
    doc.get_by_role("button", name="Opslaan").click()
    doc.get_by_text("Documentatie opgeslagen.").wait_for()
    assert doc.get_by_text("192.168.20.0/24").is_visible()
    d = db(base)["client_docs"][0]
    assert d["isp"] == "KPN Zakelijk" and d["wifi_name"] == "Wit-Praktijk", d

    # Pagina
    doc.get_by_role("tab", name="Pagina's").click()
    doc.get_by_role("button", name="Nieuwe pagina").click()
    doc.get_by_label("Titel pagina").fill("Back-upprocedure")
    doc.get_by_label("Inhoud pagina").fill("Elke nacht om 02:00 naar de Synology.\nZaterdag naar de cloud.")
    doc.get_by_role("button", name="Pagina opslaan").click()
    doc.get_by_text('Pagina "Back-upprocedure" opgeslagen.').wait_for()
    doc.get_by_role("article", name="Back-upprocedure").get_by_text("Zaterdag naar de cloud.").wait_for()
    doc.get_by_role("tab", name="Pagina's 1").wait_for()

    # Leverancier
    doc.get_by_role("tab", name="Leveranciers").click()
    doc.get_by_role("button", name="Leverancier toevoegen").click()
    doc.get_by_label("Naam *").fill("Henry Schein")
    doc.get_by_label("Levert").fill("Praktijksoftware")
    doc.get_by_label("Telefoon").fill("030 123 4567")
    doc.get_by_label("Portaal").fill("https://portaal.henryschein.example")
    doc.get_by_role("button", name="Toevoegen").click()
    doc.get_by_text('Leverancier "Henry Schein" toegevoegd.').wait_for()
    assert doc.get_by_role("link", name="030 123 4567").get_attribute("href") == "tel:0301234567"

    # Wachtwoordverwijzing
    doc.get_by_role("tab", name="Wachtwoorden").click()
    doc.get_by_role("button", name="Verwijzing toevoegen").click()
    doc.get_by_label("Naam *").fill("Router admin")
    doc.get_by_label("Kluis *").fill("Bitwarden")
    doc.get_by_label("Map of item in de kluis").fill("Klanten › Tandarts Wit › Router")
    doc.get_by_role("button", name="Toevoegen").click()
    doc.get_by_text('Verwijzing "Router admin" toegevoegd.').wait_for()
    page.screenshot(path=SHOTS + "documentatie_klant.png")

    # Bij een ticket van deze klant
    page.get_by_role("button", name="Nieuw ticket voor deze klant").click()
    page.get_by_label("Titel").fill("Mail komt niet aan")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.locator("[data-ticket-row]", has_text="Mail komt niet aan").get_by_role("button", name="Details & reacties").click()
    dlg = page.get_by_role("dialog")
    panel = dlg.get_by_role("region", name="Documentatie van de klant")
    panel.get_by_role("button", name="Documentatie Tandarts Wit", exact=False).click()
    panel.get_by_text("Microsoft 365").wait_for()
    panel.get_by_text("Bitwarden › Klanten › Tandarts Wit › Router").wait_for()
    page.screenshot(path=SHOTS + "documentatie_ticket.png")
    panel.get_by_role("button", name="Bij klant openen").click()
    page.get_by_role("region", name="IT-documentatie").wait_for()

assert not errors, errors
print("ok documentatie")
