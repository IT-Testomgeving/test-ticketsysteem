# Uitgeschakeld: hoort bij het meldportaal (rol medewerker), dat in de volgende stap verdwijnt.
# Liep op GitHub Actions soms vast bij het plaatsen van een reactie; lokaal niet te reproduceren.
from harness import *

p, browser = launch()
errors = []
with server() as base:
    ict = new_page(browser, errors); login(ict, base, "ict")
    ict.get_by_label("Titel").fill("Netwerkstoring 2e verdieping")
    ict.get_by_role("button", name="Ticket aanmaken").click()
    ict.get_by_text("Netwerkstoring 2e verdieping").wait_for()

    mw = new_page(browser, errors); login(mw, base, "mw")
    assert mw.locator("header").get_by_text("Medewerker").is_visible()
    nav = mw.locator("nav").get_by_role("button")
    labels = nav.all_inner_texts()
    assert "Mijn meldingen" in " ".join(labels) and "Nieuwe melding" in labels, labels
    assert not any(l.startswith(("Statistieken", "Gebruikers", "Mijn tickets")) for l in labels), labels
    # Geen Kritiek, wel melding maken
    mw.get_by_role("button", name="Nieuwe melding").click()
    opts = mw.locator("select[aria-label=Prioriteit] option").all_inner_texts()
    assert "Kritiek" not in opts, opts
    mw.get_by_label("Titel").fill("Mijn laptop is traag")
    mw.get_by_label("Prioriteit").select_option("Hoog")
    mw.get_by_role("button", name="Ticket aanmaken").click()
    mw.wait_for_timeout(600)
    mw.get_by_role("button", name="Mijn meldingen").click()
    mw.get_by_text("Tickets (1)").wait_for()
    assert mw.get_by_role("heading", name="Mijn meldingen").is_visible()
    # Geen beheerknoppen
    art = mw.locator("article").first
    assert art.get_by_role("button", name="Bewerken").count() == 0
    assert art.get_by_role("button", name="Verwijderen").count() == 0
    assert art.locator("select").count() == 0 and art.locator("input[type=checkbox]").count() == 0
    # Alle meldingen lezen
    mw.get_by_role("button", name="Alle tickets").click()
    mw.get_by_text("Netwerkstoring 2e verdieping").wait_for()
    # ICT plaatst interne notitie + reactie op melding van medewerker
    ict.locator("article", has_text="Mijn laptop is traag").get_by_role("button", name="Details & reacties").wait_for()
    ict.locator("article", has_text="Mijn laptop is traag").get_by_role("button", name="Details & reacties").click()
    d = ict.get_by_role("dialog")
    d.get_by_label("Interne notitie (alleen ICT en beheerders)").check()
    d.get_by_label("Reageren").fill("Oude laptop, vervangen")
    d.get_by_role("button", name="Notitie plaatsen").click()
    d.get_by_text("Oude laptop, vervangen").wait_for()
    d.get_by_label("Reageren").fill("We komen vanmiddag langs")
    d.get_by_role("button", name="Plaatsen").click()
    d.get_by_text("We komen vanmiddag langs").wait_for()
    ict.get_by_label("Status ticket 2").select_option("In behandeling")
    # Medewerker ziet (live) status en publieke reactie, niet de interne notitie
    mw.get_by_role("button", name="Mijn meldingen").click()
    mw.locator("article").get_by_text("In behandeling").wait_for(timeout=4000)
    mw.locator("article").get_by_role("button", name="Details & reacties").click()
    md = mw.get_by_role("dialog")
    md.get_by_text("We komen vanmiddag langs").wait_for()
    assert md.get_by_text("Oude laptop, vervangen").count() == 0
    assert md.get_by_label("Interne notitie (alleen ICT en beheerders)").count() == 0
    assert md.get_by_label("Bijlagen toevoegen").count() == 1  # eigen melding
    md.get_by_label("Reageren").fill("Top, ik ben er na 13:00")
    md.get_by_role("button", name="Plaatsen").click()
    md.get_by_text("Top, ik ben er na 13:00").wait_for()
    mw.screenshot(path=SHOTS + "f7_portaal.png")
    mw.keyboard.press("Escape")
    # Op melding van een ander: geen uploadknop
    mw.get_by_role("button", name="Alle tickets").click()
    mw.locator("article", has_text="Netwerkstoring").get_by_role("button", name="Details & reacties").click()
    mw.get_by_role("dialog").get_by_text("Bijlagen (0)").wait_for()
    assert mw.get_by_role("dialog").get_by_label("Bijlagen toevoegen").count() == 0
    print("f7 ok, paginafouten:", errors)
browser.close(); p.stop()
