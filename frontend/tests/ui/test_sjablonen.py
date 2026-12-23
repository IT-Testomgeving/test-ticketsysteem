from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")

    # Sjablonen aanmaken in Instellingen
    page.get_by_role("button", name="Instellingen").click()
    s = page.get_by_role("region", name="Sjablonen")
    s.get_by_role("button", name="Ticketsjabloon toevoegen").click()
    f = s.get_by_role("form", name="Ticketsjabloon")
    f.get_by_label("Naam sjabloon").fill("Nieuwe medewerker")
    f.get_by_label("Titel ticket").fill("Onboarding nieuwe medewerker")
    f.get_by_label("Omschrijving ticket").fill("Naam:\nStartdatum:")
    f.get_by_label("Prioriteit sjabloon").select_option("Hoog")
    f.get_by_label("Categorie sjabloon").select_option("Account & toegang")
    f.get_by_label("Checklist sjabloon").fill("Account aanmaken\nLicentie toewijzen\n\nLaptop klaarzetten")
    f.get_by_role("button", name="Toevoegen").click()
    s.get_by_text('Sjabloon "Nieuwe medewerker" toegevoegd.').wait_for()
    s.get_by_text("Onboarding nieuwe medewerker · Hoog · Account & toegang · 3 stappen").wait_for()
    s.get_by_role("button", name="Vaste tekst toevoegen").click()
    f2 = s.get_by_role("form", name="Vaste tekst")
    f2.get_by_label("Naam sjabloon").fill("Wachtwoord verstuurd")
    f2.get_by_label("Tekst").fill("Tijdelijk wachtwoord per sms verstuurd naar de klant.")
    f2.get_by_role("button", name="Toevoegen").click()
    s.get_by_text('Sjabloon "Wachtwoord verstuurd" toegevoegd.').wait_for()
    # Dubbele naam
    s.get_by_role("button", name="Ticketsjabloon toevoegen").click()
    f = s.get_by_role("form", name="Ticketsjabloon")
    f.get_by_label("Naam sjabloon").fill("nieuwe medewerker")
    f.get_by_label("Titel ticket").fill("x")
    f.get_by_role("button", name="Toevoegen").click()
    s.get_by_text("Er is al een sjabloon met deze naam").wait_for()
    f.get_by_role("button", name="Annuleren").click()

    # Nieuw ticket vanuit sjabloon
    page.get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Sjabloon").select_option(label="Nieuwe medewerker")
    assert page.get_by_label("Titel").input_value() == "Onboarding nieuwe medewerker"
    assert page.get_by_label("Prioriteit").input_value() == "Hoog"
    assert page.get_by_label("Categorie").input_value() == "Account & toegang"
    page.get_by_text("Checklist (3 stappen)").wait_for()
    page.get_by_label("Titel").fill("Onboarding Jan Jansen")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.wait_for_timeout(700)
    assert len(db(base)["ticket_checklist_items"]) == 3
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    assert page.get_by_label("Sjabloon").input_value() == ""

    page.get_by_role("button", name="Alle tickets").click()
    card = page.locator("[data-ticket-row]", has_text="Onboarding Jan Jansen")
    card.get_by_text("0/3", exact=True).wait_for()
    card.get_by_role("button", name="Details & reacties").click()
    d = page.get_by_role("dialog")
    c = d.get_by_role("region", name="Checklist")
    c.get_by_role("checkbox", name="Account aanmaken").check()
    c.get_by_text("1 van 3 klaar").wait_for()
    c.get_by_label("Nieuwe checklistregel").fill("Uitleg Teams geven")
    c.get_by_role("button", name="Toevoegen").click()
    c.get_by_text("1 van 4 klaar").wait_for()
    c.get_by_role("button", name='Regel "Licentie toewijzen" verwijderen').click()
    c.get_by_text("1 van 3 klaar").wait_for()
    d.get_by_text("vinkte af:").wait_for()

    # Vaste tekst invoegen
    d.get_by_label("Vaste tekst invoegen").select_option(label="Wachtwoord verstuurd")
    assert d.get_by_label("Reageren").input_value() == "Tijdelijk wachtwoord per sms verstuurd naar de klant."
    d.get_by_role("button", name="Notitie plaatsen").click()
    d.locator("li", has_text="Tijdelijk wachtwoord per sms").first.wait_for()
    page.screenshot(path=SHOTS + "checklist.png")
    page.keyboard.press("Escape")
    card.get_by_text("1/3", exact=True).wait_for()

    # Sjabloon bewerken en verwijderen
    page.get_by_role("button", name="Instellingen").click()
    s.locator("li", has_text="Wachtwoord verstuurd").get_by_role("button", name="Verwijderen").click()
    s.get_by_text('Sjabloon "Wachtwoord verstuurd" verwijderd.').wait_for()
    s.locator("li", has_text="Nieuwe medewerker").get_by_role("button", name="Bewerken").click()
    f = s.get_by_role("form", name="Ticketsjabloon")
    assert f.get_by_label("Checklist sjabloon").input_value() == "Account aanmaken\nLicentie toewijzen\nLaptop klaarzetten"
    f.get_by_label("Checklist sjabloon").fill("Account aanmaken")
    f.get_by_role("button", name="Opslaan").click()
    s.get_by_text("Onboarding nieuwe medewerker · Hoog · Account & toegang · 1 stappen").wait_for()
    page.screenshot(path=SHOTS + "sjablonen.png", full_page=True)
    print("sjablonen ok, paginafouten:", errors)
browser.close(); p.stop()
