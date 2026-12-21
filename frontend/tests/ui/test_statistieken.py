from harness import *
from datetime import datetime, timedelta, timezone
import random

random.seed(4)
p, browser = launch()
errors = []
with server() as base:
    ICT = "22222222-2222-2222-2222-222222222222"; ADMIN = "11111111-1111-1111-1111-111111111111"
    now = datetime.now(timezone.utc)
    rows = []
    cats = ["Hardware", "Software", "Netwerk", "Account & toegang", "Printer", None]
    for i in range(1, 61):
        created = now - timedelta(days=random.uniform(0, 85))
        closed = random.random() < 0.6
        resolved = created + timedelta(hours=random.uniform(1, 72)) if closed else None
        if resolved and resolved > now: resolved = now
        due = created + timedelta(hours=random.choice([4, 9, 30, 50]))
        rows.append({"id": i, "title": f"Ticket {i}", "description": "", "status": random.choice(["Opgelost", "Gesloten"]) if closed else random.choice(["Open", "In behandeling", "Wacht op klant"]),
                     "priority": random.choice(["Laag", "Normaal", "Hoog", "Kritiek"]), "category": random.choice(cats),
                     "assigned_to": random.choice([ICT, ADMIN, None]), "created_by": ICT, "created_at": created.isoformat(),
                     "due_at": due.isoformat(), "resolved_at": resolved.isoformat() if resolved else None, "updated_at": None, "updated_by": None})
    patch(base, "tickets", insert=rows)
    page = new_page(browser, errors)
    login(page, base, "admin")
    page.get_by_role("button", name="Statistieken").click()
    page.get_by_text("Tickets per week").wait_for()
    svg = page.get_by_role("img", name="Lijngrafiek: aangemaakte en opgeloste tickets per week")
    box = svg.bounding_box()
    page.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5)
    page.get_by_text("Week van", exact=False).first.wait_for()
    page.screenshot(path=SHOTS + "f4_stats.png", full_page=True)
    page.locator("section", has_text="Openstaand per categorie").get_by_role("button", name="Tabel tonen").click()
    assert page.get_by_role("columnheader", name="Open tickets").first.is_visible()
    page.get_by_label("Periode").select_option("30")
    page.get_by_text("Aangemaakt en opgelost, laatste 30 dagen").wait_for()
    # ICT ziet statistieken ook
    print("f4 ok, paginafouten:", errors)
browser.close(); p.stop()
