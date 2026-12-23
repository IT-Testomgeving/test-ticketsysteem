from harness import *
import urllib.request

p, browser = launch()
errors = []
with server() as base:
    # Ingelogd blijven (standaard aan): nieuw tabblad is meteen ingelogd
    ctx = browser.new_context(viewport={"width": 1400, "height": 900})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "/")
    assert page.get_by_label("Ingelogd blijven op dit apparaat").is_checked()
    page.get_by_label("E-mailadres").fill(USERS["ict"])
    page.get_by_label("Wachtwoord").fill(PASSWORD)
    page.get_by_role("button", name="Inloggen").click()
    page.get_by_role("button", name="Uitloggen").wait_for()
    assert page.evaluate("Object.keys(localStorage).some(k => k.includes('auth-token'))")
    tab2 = ctx.new_page()
    tab2.goto(base + "/")
    tab2.get_by_role("button", name="Uitloggen").wait_for()

    # Verlopen sessie: de app ververst hem zelf en blijft ingelogd
    urllib.request.urlopen(base + "/__revoke?user=22222222-2222-2222-2222-222222222222")
    page.reload()
    page.get_by_role("button", name="Uitloggen").wait_for()
    page.wait_for_timeout(1500)
    assert page.get_by_role("button", name="Uitloggen").is_visible()
    assert log(base).get("refreshes", 0) >= 1
    page.get_by_role("button", name="Uitloggen").click()
    page.get_by_label("E-mailadres").wait_for()
    ctx.close()

    # Niet ingelogd blijven: sessie alleen in dit tabblad
    ctx = browser.new_context(viewport={"width": 1400, "height": 900})
    page = ctx.new_page()
    page.goto(base + "/")
    page.get_by_label("Ingelogd blijven op dit apparaat").uncheck()
    page.get_by_label("E-mailadres").fill(USERS["ict"])
    page.get_by_label("Wachtwoord").fill(PASSWORD)
    page.get_by_role("button", name="Inloggen").click()
    page.get_by_role("button", name="Uitloggen").wait_for()
    assert not page.evaluate("Object.keys(localStorage).some(k => k.includes('auth-token'))")
    assert page.evaluate("Object.keys(sessionStorage).some(k => k.includes('auth-token'))")
    page.reload()
    page.get_by_role("button", name="Uitloggen").wait_for()  # herladen in hetzelfde tabblad: nog ingelogd
    tab2 = ctx.new_page()
    tab2.goto(base + "/")
    tab2.get_by_label("E-mailadres").wait_for()  # nieuw tabblad / browser opnieuw: inloggen
    tab2.wait_for_timeout(300)
    assert not tab2.get_by_label("Ingelogd blijven op dit apparaat").is_checked()  # keuze onthouden
    ctx.close()
    print("ingelogd blijven ok, paginafouten:", errors)
browser.close(); p.stop()
