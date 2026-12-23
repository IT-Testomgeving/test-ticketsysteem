import os
import json, sys
from playwright.sync_api import sync_playwright
dist = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist')
tickets = [{"id": 2, "title": "Printer kapot", "description": "3e verdieping", "status": "Open", "priority": "Hoog", "created_at": "x"},
           {"id": 1, "title": "Wachtwoord reset", "description": "", "status": "Opgelost", "priority": "Normaal", "created_at": "x"}]
calls = {"tickets": 0, "delete": 0, "post": []}
def handle(route):
    req = route.request; url = req.url
    if url.endswith('/api/health'):
        return route.fulfill(json={"status": "online", "application": "x"})
    if url.endswith('/api/tickets') and req.method == 'GET':
        calls["tickets"] += 1; return route.fulfill(json=tickets)
    if url.endswith('/api/tickets') and req.method == 'POST':
        calls["post"].append(json.loads(req.post_data)); return route.fulfill(status=201, json={"id": 3})
    if req.method == 'DELETE':
        calls["delete"] += 1; return route.fulfill(json={})
    if '/assets/' in url or url.endswith('.png') or url.endswith('.svg'):
        path = dist + url.split('http://app.test')[1]
        ct = 'text/javascript' if path.endswith('.js') else 'text/css' if path.endswith('.css') else 'image/png'
        return route.fulfill(path=path, content_type=ct)
    return route.fulfill(path=dist + '/index.html', content_type='text/html')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1400, "height": 900})
    errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route("http://app.test/**", handle)
    pg.goto("http://app.test/"); pg.wait_for_timeout(800)
    pg.get_by_role("button", name="Instellingen").click(); pg.wait_for_timeout(800)
    pg.screenshot(path="/tmp/ticket-shots/settings.png", full_page=True)
    assert pg.get_by_text("Online").is_visible()
    pg.get_by_label("Startpagina").select_option("tickets")
    pg.get_by_label("Standaard statusfilter").select_option("Open")
    pg.get_by_label("Standaardprioriteit nieuw ticket").select_option("Hoog")
    pg.get_by_label("Bevestiging vragen bij verwijderen").uncheck()
    pg.reload(); pg.wait_for_timeout(800)
    assert pg.locator("h2").inner_text() == "Alle tickets", pg.locator("h2").inner_text()
    assert pg.get_by_text("Tickets (1)").is_visible()  # filter Open
    pg.get_by_role("button", name="Verwijderen").first.click(); pg.wait_for_timeout(300)
    assert calls["delete"] == 0  # geen bevestiging, maar pas na 10 s (ongedaan maken)
    pg.get_by_role("status", name="Ongedaan maken").wait_for()
    pg.wait_for_timeout(10800)
    assert calls["delete"] == 1
    pg.get_by_role("button", name="Nieuw ticket").click()
    assert pg.get_by_label("Prioriteit").input_value() == "Hoog"
    pg.get_by_label("Titel").fill("Test"); pg.get_by_role("button", name="Ticket aanmaken").click(); pg.wait_for_timeout(300)
    assert calls["post"][-1]["priority"] == "Hoog"
    pg.get_by_role("button", name="Instellingen").click(); pg.wait_for_timeout(300)
    pg.get_by_role("button", name="Standaardinstellingen herstellen").click()
    pg.reload(); pg.wait_for_timeout(800)
    assert pg.locator("h2").inner_text() == "Dashboard"
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.get_by_role("button", name="Menu", exact=True).click()
    pg.get_by_role("button", name="Instellingen").click(); pg.wait_for_timeout(300)
    pg.screenshot(path="/tmp/ticket-shots/settings_mobile.png", full_page=True)
    print("errors:", errors); print("ALLES OK")
    b.close()
