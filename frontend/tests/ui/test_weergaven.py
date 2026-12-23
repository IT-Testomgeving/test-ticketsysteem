from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    for t, pr in [("Printer doet het niet", "Kritiek"), ("Wifi valt weg", "Normaal"), ("Server plat", "Kritiek")]:
        api(page, "POST", "/api/tickets", {"title": t, "priority": pr})
    page.reload()
    page.get_by_role("button", name="Alle tickets").click()
    views = page.get_by_role("region", name="Opgeslagen weergaven")

    # Filters zetten en als gedeelde weergave opslaan
    page.get_by_label("Prioriteit", exact=True).select_option("Kritiek")
    page.get_by_text("Tickets (2)").wait_for()
    views.get_by_role("button", name="+ Huidige filters opslaan").click()
    views.get_by_label("Naam weergave").fill("Alle kritieke")
    views.get_by_label("Delen met het team").check()
    views.get_by_role("button", name="Opslaan").click()
    page.get_by_text('Weergave "Alle kritieke" opgeslagen.').wait_for()
    v = db(base)["saved_views"][0]
    assert v["shared"] and v["config"]["filters"]["priority"] == "Kritiek" and v["config"]["layout"] == "lijst", v

    # Persoonlijke weergave met zoekterm en bord
    page.get_by_role("button", name="Filters wissen (1)").click()
    page.get_by_label("Zoek tickets").fill("wifi")
    page.get_by_role("group", name="Weergave lijst of bord").get_by_role("button", name="Bord").click()
    views.get_by_role("button", name="+ Huidige filters opslaan").click()
    views.get_by_label("Naam weergave").fill("Wifi op bord")
    views.get_by_role("button", name="Opslaan").click()
    page.get_by_text('Weergave "Wifi op bord" opgeslagen.').wait_for()
    views.get_by_role("button", name="+ Huidige filters opslaan").click()
    views.get_by_label("Naam weergave").fill("wifi OP BORD")
    views.get_by_role("button", name="Opslaan").click()
    views.get_by_text("Er is al een weergave met deze naam").wait_for()
    views.get_by_role("button", name="Annuleren").click()

    # Wisselen tussen weergaven
    views.get_by_role("button", name="Alle kritieke (gedeeld)", exact=True).click()
    page.get_by_text("Tickets (2)").wait_for()
    assert page.get_by_label("Zoek tickets").input_value() == ""
    page.get_by_text("Alles selecteren (2)").wait_for()  # lijst
    views.get_by_role("button", name="Wifi op bord", exact=True).click()
    page.get_by_text("Tickets (1)").wait_for()
    page.get_by_role("group", name="Open", exact=True).get_by_text("Wifi valt weg").wait_for()
    page.screenshot(path=SHOTS + "weergaven.png")

    # Collega ziet alleen de gedeelde, zonder verwijderknop
    page2 = new_page(browser, errors)
    login(page2, base, "ict")
    page2.get_by_role("button", name="Alle tickets").click()
    v2 = page2.get_by_role("region", name="Opgeslagen weergaven")
    v2.get_by_role("button", name="Alle kritieke (gedeeld)", exact=True).wait_for()
    assert v2.get_by_role("button", name="Wifi op bord", exact=True).count() == 0
    assert v2.get_by_role("button", name="Weergave Alle kritieke verwijderen").count() == 0

    # Verwijderen
    views.get_by_role("button", name="Weergave Wifi op bord verwijderen").click()
    views.get_by_role("button", name="Wifi op bord", exact=True).wait_for(state="detached")
    print("weergaven ok, paginafouten:", errors)
browser.close(); p.stop()
