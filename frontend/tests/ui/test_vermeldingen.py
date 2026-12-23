from harness import *

p, browser = launch()
errors = []
with server() as base:
    # Beheerder: desktopmeldingen aan (Notification nagebootst)
    admin = new_page(browser, errors)
    admin.add_init_script("""
      window.__notes = []
      window.Notification = class { constructor(t, o) { window.__notes.push(o.body) } close() {} }
      window.Notification.permission = 'granted'
      window.Notification.requestPermission = async () => 'granted'
    """)
    login(admin, base, "admin")
    admin.get_by_role("button", name="Instellingen").click()
    admin.get_by_text("Desktopmeldingen", exact=True).click()
    admin.get_by_role("button", name="Dashboard").click()
    admin.get_by_role("button", name="Meldingen", exact=True).wait_for()

    # Piet noemt Thijn via de suggesties
    ict = new_page(browser, errors)
    login(ict, base, "ict")
    tid = api(ict, "POST", "/api/tickets", {"title": "Server plat"})["data"]["id"]
    ict.reload()
    ict.get_by_role("button", name="Alle tickets").click()
    ict.locator("[data-ticket-row]", has_text="Server plat").get_by_role("button", name="Details & reacties").click()
    d = ict.get_by_role("dialog")
    box = d.get_by_label("Reageren")
    box.click()
    box.type("Kun je kijken @Th")
    d.get_by_role("listbox", name="Collega noemen").get_by_text("@Thijn").wait_for()
    box.press("Tab")
    assert box.input_value() == "Kun je kijken @Thijn ", box.input_value()
    box.type("? Dank!")
    d.get_by_role("button", name="Notitie plaatsen").click()
    d.locator("li", has_text="Kun je kijken").locator("span", has_text="@Thijn").first.wait_for()

    # Klik buiten de suggesties: Escape sluit alleen de lijst
    box.type("@Pi")
    d.get_by_role("listbox", name="Collega noemen").wait_for()
    box.press("Escape")
    assert d.get_by_role("listbox", name="Collega noemen").count() == 0
    assert d.is_visible()
    box.fill("")

    # Toewijzen aan Thijn geeft ook een melding
    api(ict, "PATCH", f"/api/tickets/{tid}/assign", {"assigned_to": "11111111-1111-1111-1111-111111111111"})

    # Beheerder: belletje met 2 ongelezen + desktopmeldingen
    admin.reload()
    bell = admin.get_by_role("button", name="Meldingen (2 ongelezen)")
    bell.wait_for()
    admin.wait_for_timeout(500)
    bell.click()
    panel = admin.get_by_role("dialog", name="Meldingen")
    panel.get_by_text("Piet noemde je in #1 Server plat").wait_for()
    panel.get_by_text("Piet wees #1 Server plat aan je toe").wait_for()
    admin.screenshot(path=SHOTS + "meldingen.png")
    panel.get_by_text("Piet noemde je in #1 Server plat").click()
    detail = admin.get_by_role("dialog").filter(has_text="Ticket #1")
    detail.wait_for()
    mention = detail.locator("li", has_text="Kun je kijken").locator("span", has_text="@Thijn").first
    assert "bg-amber-100" in mention.get_attribute("class")  # jijzelf: gemarkeerd
    admin.keyboard.press("Escape")
    admin.get_by_role("button", name="Meldingen (1 ongelezen)").click()
    panel.get_by_role("button", name="Alles gelezen").click()
    admin.get_by_role("button", name="Meldingen", exact=True).wait_for()

    # Nieuwe melding terwijl het tabblad open staat -> desktopmelding
    assert admin.evaluate("window.__notes.length") == 0  # bestaande meldingen niet opnieuw
    api(ict, "POST", f"/api/tickets/{tid}/comments", {"body": "@thijn nog een vraag"})
    admin.evaluate("window.dispatchEvent(new Event('focus'))")
    admin.get_by_role("button", name="Alle tickets").click()
    admin.wait_for_timeout(31500)
    notes = admin.evaluate("window.__notes")
    assert len(notes) == 1 and "noemde je" in notes[0], notes
    print("vermeldingen ok, paginafouten:", errors)
browser.close(); p.stop()
