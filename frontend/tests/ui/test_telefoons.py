# Elke telefoon, klein tot groot en liggend: niets breder dan het scherm, alles goed aan te tikken,
# invoer minstens 16px (geen inzoomen op iPhone) en tekst minstens 12px.
from harness import *
import os

CHECK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "phone_check.js")).read()
SIZES = [(280, 653), (320, 568), (360, 740), (390, 844), (430, 932), (667, 375), (932, 430)]
PAGES = ["Dashboard", "Alle tickets", "Projecten", "Klanten", "Agenda", "Werkdruk", "Facturatie", "Instellingen", "Auditlog"]

p, browser = launch()
errors = []
problems = {}
with server() as base:
    for (w, h) in SIZES:
        ctx = browser.new_context(viewport={"width": w, "height": h}, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        login(page, base, "admin")
        if not api(page, "GET", "/api/clients")["data"]:
            cid = api(page, "POST", "/api/clients", {"name": "Tandartspraktijk Van der Wijngaarden-Hoogendoorn", "phone": "030 123 4567"})["data"]["id"]
            tid = api(page, "POST", "/api/tickets", {"title": "Printer op de eerste verdieping drukt alleen lege paginas af", "client_id": cid, "priority": "Kritiek"})["data"]["id"]
            api(page, "PUT", f"/api/tickets/{tid}/labels", {"labels": ["wacht op levering"]})
        page.reload()
        menu = page.get_by_role("button", name="Menu", exact=True)
        menu.wait_for()
        assert page.evaluate("() => window.innerWidth") == w, f"{w}: pagina is uitgezoomd"
        for name in PAGES:
            menu.click()
            page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name=name, exact=True).click()
            page.wait_for_timeout(350)
            found = page.evaluate(CHECK, w)
            if found: problems[f"{w}x{h} {name}"] = found
            if name == "Alle tickets":
                page.locator("[data-ticket-row]").first.get_by_role("button", name="Details & reacties").click()
                page.get_by_role("dialog").wait_for()
                page.wait_for_timeout(300)
                found = page.evaluate(CHECK, w)
                if found: problems[f"{w}x{h} ticket"] = found
                page.keyboard.press("Escape")
                page.wait_for_timeout(250)
        ctx.close()

for k, v in problems.items():
    print(k)
    for x in v: print("   ", x)
assert not problems, "telefoonweergave heeft problemen"
assert not errors, errors
print("ok telefoons")
