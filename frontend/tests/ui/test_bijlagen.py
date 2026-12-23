from harness import *

open('/tmp/scherm.png', 'wb').write(b'\x89PNG\r\n\x1a\nfake-image-data')
open('/tmp/foutlog.txt', 'w').write('logregel\n')
open('/tmp/virus.exe', 'w').write('x')

p, browser = launch()
errors = []
with server() as base:
    page = new_page(browser, errors)
    login(page, base, "ict")
    page.get_by_role("navigation", name="Hoofdmenu").get_by_role("button", name="Nieuw ticket").click()
    page.get_by_label("Titel").fill("Scherm geeft strepen")
    page.get_by_role("button", name="Ticket aanmaken").click()
    page.get_by_role("button", name="Details & reacties").click()
    dlg = page.get_by_role("dialog")
    dlg.get_by_text("Bijlagen (0)").wait_for()
    dlg.get_by_label("Bijlagen toevoegen").set_input_files(["/tmp/scherm.png", "/tmp/foutlog.txt"])
    dlg.get_by_text("Bijlagen (2)").wait_for(timeout=8000)
    lg = log(base)
    assert len(lg["objects"]) == 2, lg["objects"]
    d = db(base)
    assert sorted(a["file_name"] for a in d["ticket_attachments"]) == ["foutlog.txt", "scherm.png"]
    assert sum(1 for e in d["ticket_events"] if e["type"] == "attachment_added") == 2
    dlg.get_by_text("voegde bijlage").first.wait_for()
    # Niet toegestaan type
    dlg.get_by_label("Bijlagen toevoegen").set_input_files(["/tmp/virus.exe"])
    dlg.get_by_text("virus.exe: Dit bestandstype is niet toegestaan", exact=False).wait_for()
    # Download vraagt een link aan
    print([b for b in dlg.get_by_role("button").all_inner_texts()][:8])
    with page.expect_download() as dl:
        dlg.locator("li", has_text="scherm.png").get_by_role("button").first.click()
    assert dl.value.url.endswith("download=scherm.png"), dl.value.url
    page.screenshot(path=SHOTS + "f5_bijlagen.png")
    # Verwijderen
    dlg.get_by_role("button", name="Bijlage foutlog.txt verwijderen").click()
    dlg.get_by_text("Bijlagen (1)").wait_for()
    assert len(log(base)["objects"]) == 1
    print("f5 ok, paginafouten:", errors)
browser.close(); p.stop()
