from harness import *

p, browser = launch()
errors = []
with server() as base:
    a = new_page(browser, errors); login(a, base, "admin")
    b = new_page(browser, errors); login(b, base, "ict")
    a.locator("header").get_by_text("Live", exact=True).wait_for(timeout=8000)
    b.locator("header").get_by_text("Live", exact=True).wait_for(timeout=8000)

    # Beheerder maakt ticket -> verschijnt direct bij ICT
    a.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    a.get_by_label("Titel").fill("Live test")
    a.get_by_role("button", name="Ticket aanmaken").click()
    b.get_by_text("Live test").wait_for(timeout=3000)
    # Status wijzigen -> bij ICT direct bijgewerkt
    a.get_by_label("Status ticket 1").select_option("Wacht op klant")
    b.wait_for_function("document.querySelector('[aria-label=\"Status ticket 1\"]').value === 'Wacht op klant'", timeout=3000)
    # Detailvenster open bij ICT, beheerder reageert -> reactie verschijnt
    b.get_by_role("button", name="Details & reacties").click()
    a.get_by_role("button", name="Details & reacties").click()
    a.get_by_role("dialog").get_by_label("Reageren").fill("Ik bel de gebruiker even")
    a.get_by_role("dialog").get_by_role("button", name="Notitie plaatsen").click()
    b.get_by_role("dialog").get_by_text("Ik bel de gebruiker even").wait_for(timeout=3000)
    lg = log(base)
    assert lg["joins"] >= 2 and len(lg["broadcasts"]) >= 3, lg["broadcasts"]
    assert all(m["private"] and set(m["payload"]) == {"id", "kind"} for m in lg["broadcasts"])
    b.screenshot(path=SHOTS + "f6_live.png")
    print("f6 ok, paginafouten:", errors)
browser.close(); p.stop()
