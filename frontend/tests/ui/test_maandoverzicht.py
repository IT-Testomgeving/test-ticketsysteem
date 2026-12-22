from harness import *
import subprocess

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "admin")
    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Nieuwe klant").click()
    page.get_by_label("Naam *").fill("Apotheek & Zn.")
    page.get_by_label("Klantnummer").fill("K-007")
    page.get_by_label("Adres").fill("Dorpsstraat 1, Utrecht")
    page.get_by_role("button", name="Klant toevoegen").click()
    page.get_by_text('Klant "Apotheek & Zn." toegevoegd.').wait_for()
    cid = db(base)["clients"][0]["id"]
    api(page, "POST", f"/api/clients/{cid}/contracts", {"name": "Beheer", "type": "Strippenkaart", "start_date": "2026-01-01", "hourly_rate": 85})
    api(page, "POST", f"/api/clients/{cid}/bundles", {"hours": 10, "purchase_date": "2026-11-01"})
    tid = api(page, "POST", "/api/tickets", {"title": "Printer storing", "client_id": cid})["data"]["id"]
    api(page, "POST", f"/api/tickets/{tid}/time", {"work_date": "2026-11-03", "minutes": 90, "description": "Toner vervangen"})
    api(page, "POST", f"/api/tickets/{tid}/time", {"work_date": "2026-11-04", "minutes": 30, "description": "Uitzoeken", "billable": False})
    page.reload()

    page.get_by_role("button", name="Klanten").click()
    page.get_by_role("button", name="Apotheek & Zn.").click()
    r = page.get_by_role("region", name="Maandoverzicht")
    r.get_by_label("Maand voor overzicht").fill("2026-11")
    with page.expect_download() as dl:
        r.get_by_role("button", name="Maandoverzicht (PDF)").click()
    name = dl.value.suggested_filename
    assert name == "Urenoverzicht Apotheek Zn. 2026-11.pdf", name
    path = "/tmp/maandoverzicht.pdf"
    dl.value.save_as(path)
    assert open(path, "rb").read(5) == b"%PDF-"
    text = subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True).stdout
    for needle in ["Urenoverzicht", "november 2026", "Apotheek & Zn.", "Klantnummer: K-007", "Dorpsstraat 1, Utrecht",
                   "Contract: Beheer (Strippenkaart, € 85,00 per uur excl. btw)", "Toner vervangen", "1 uur 30 min",
                   "€ 127,50", "(niet factureerbaar)", "Strippenkaart", "Saldo op 01-11-2026", "8 uur 30 min", "Pagina 1 van 1"]:
        assert needle in text, (needle, text)

    # Op de pagina Uren: eerst een klant kiezen
    page.get_by_role("button", name="Uren", exact=True).click()
    r2 = page.get_by_role("region", name="Maandoverzicht")
    assert r2.get_by_role("button", name="Maandoverzicht (PDF)").is_disabled()
    r2.get_by_label("Klant voor maandoverzicht").select_option(label="Apotheek & Zn.")
    r2.get_by_label("Maand voor overzicht").fill("2026-10")
    with page.expect_download() as dl2:
        r2.get_by_role("button", name="Maandoverzicht (PDF)").click()
    dl2.value.save_as("/tmp/leeg.pdf")
    text2 = subprocess.run(["pdftotext", "-layout", "/tmp/leeg.pdf", "-"], capture_output=True, text=True).stdout
    assert "Geen uren geboekt in deze maand." in text2, text2
    subprocess.run(["pdftoppm", "-png", "-r", "70", "-f", "1", "-l", "1", path, SHOTS + "maandoverzicht"])
    print("maandoverzicht ok, paginafouten:", errors)
browser.close(); p.stop()
