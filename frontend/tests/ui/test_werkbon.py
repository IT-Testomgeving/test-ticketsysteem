from harness import *
import subprocess

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    cid = api(page, "POST", "/api/clients", {"name": "Bakkerij De Korrel", "address": "Dorpsstraat 1, Utrecht"})["data"]["id"]
    tid = api(page, "POST", "/api/tickets", {"title": "Kassa-pc vervangen", "client_id": cid})["data"]["id"]
    page.reload()
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Alle tickets").click()
    page.locator("[data-ticket-row]", has_text="Kassa-pc vervangen").get_by_role("button", name="Details & reacties").click()
    dlg = page.get_by_role("dialog")
    sec = dlg.get_by_role("region", name="Werkbonnen")
    sec.get_by_role("button", name="Werkbon maken").click()
    form = sec.get_by_role("form", name="Werkbon maken")
    form.get_by_label("Tijd", exact=True).fill("1:30")
    form.get_by_label("Naam klant (ondertekenaar)").fill("Jan Korrel")
    form.get_by_label("Uitgevoerde werkzaamheden").fill("Kassa-pc vervangen, bonprinter ingesteld en getest met de klant.")
    form.get_by_role("button", name="Materiaal toevoegen").click()
    form.get_by_label("Materiaal 1", exact=True).fill("USB-kabel bonprinter")
    form.get_by_label("Aantal 1", exact=True).fill("2")

    # Zonder handtekening: melding
    form.get_by_role("button", name="Ondertekend opslaan").click()
    form.get_by_role("alert").get_by_text("Laat de klant eerst tekenen.").wait_for()

    # Tekenen met de muis
    box = form.get_by_role("img", name="Handtekening").bounding_box()
    x, y = box["x"] + 30, box["y"] + box["height"] / 2
    page.mouse.move(x, y); page.mouse.down()
    for i in range(1, 25):
        page.mouse.move(x + i * 12, y + (15 if i % 2 else -15), steps=2)
    page.mouse.up()
    page.screenshot(path=SHOTS + "werkbon_form.png", full_page=True)

    with page.expect_download() as dl:
        form.get_by_role("button", name="Ondertekend opslaan").click()
    path = dl.value.path()
    dl.value.save_as(SHOTS + "werkbon.pdf")
    assert dl.value.suggested_filename.startswith("Werkbon WB-"), dl.value.suggested_filename
    text = subprocess.run(["pdftotext", path, "-"], capture_output=True, text=True).stdout
    for needle in ["Werkbon", "Bakkerij De Korrel", "Dorpsstraat 1", "Kassa-pc vervangen", "USB-kabel bonprinter", "Jan Korrel", "1u 30m"]:
        assert needle in text, (needle, text)
    sec.get_by_text("getekend door Jan Korrel", exact=False).wait_for()
    w = db(base)["work_orders"][0]
    assert w["signature"].startswith("data:image/png;base64,") and len(w["signature"]) > 500
    e = [x for x in db(base)["time_entries"] if x["ticket_id"] == tid]
    assert len(e) == 1 and e[0]["minutes"] == 90, e
    dlg.get_by_text("maakte werkbon", exact=False).wait_for()
    page.screenshot(path=SHOTS + "werkbon_lijst.png", full_page=True)

assert not errors, errors
print("ok werkbon")
