from harness import *

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    for t in ["Printer kapot", "Wifi valt weg"]:
        api(page, "POST", "/api/tickets", {"title": t})
    page.reload()
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Alle tickets").click()
    row = page.locator("[data-ticket-row]", has_text="Wifi valt weg")

    # Gewijzigd ticket licht kort op
    row.get_by_label("Status ticket 2").select_option("In behandeling")
    page.locator("tr[data-flash]", has_text="Wifi valt weg").wait_for()
    page.wait_for_timeout(1400)
    assert page.locator("tr[data-flash]").count() == 0

    # Sluiten en meteen opnieuw openen: het ticket blijft open
    row.get_by_role("button", name="Details & reacties").click()
    page.get_by_role("dialog").get_by_role("heading", name="Wifi valt weg").wait_for()
    page.keyboard.press("Escape")
    row.get_by_role("button", name="Details & reacties").click()
    page.wait_for_timeout(500)
    assert page.get_by_role("dialog").get_by_role("heading", name="Wifi valt weg").is_visible()
    page.keyboard.press("Escape")
    page.get_by_role("dialog").wait_for(state="detached")

    # Verwijderen: eerst dichtklappen, dan weg
    row.get_by_role("button", name="Verwijderen").click()
    page.locator("tr[data-leaving]", has_text="Wifi valt weg").wait_for()
    row.wait_for(state="detached")

    # Beperk beweging: geen animaties
    ctx = browser.new_context(reduced_motion="reduce", viewport={"width": 1200, "height": 800})
    pg = ctx.new_page()
    login(pg, base, "ict")
    pg.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Alle tickets").click()
    pg.locator("[data-ticket-row]").first.get_by_role("button", name="Details & reacties").click()
    anim = pg.evaluate("() => getComputedStyle(document.querySelector('.ticket-panel')).animationName")
    assert anim == "none", anim

assert not errors, errors
print("ok animaties")
