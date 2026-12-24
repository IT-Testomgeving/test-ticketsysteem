import os
import json, sys, base64, time
from playwright.sync_api import sync_playwright
dist = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist'); SHOTS = os.environ.get('SHOTS', '/tmp/ticket-shots/'); os.makedirs(SHOTS, exist_ok=True)
SB = "https://sb.test"
ADMIN = {"id": "11111111-1111-1111-1111-111111111111", "email": "thijn@ictmyday.nl", "full_name": "Thijn Vennink", "role": "beheerder", "active": True}
ICT = {"id": "22222222-2222-2222-2222-222222222222", "email": "piet@ictmyday.nl", "full_name": "Piet Jansen", "role": "ict", "active": True}
def jwt(uid):
    b = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
    return b({"alg": "HS256", "typ": "JWT"}) + "." + b({"sub": uid, "exp": int(time.time()) + 3600, "role": "authenticated", "aud": "authenticated"}) + ".sig"
def session(u):
    return {"access_token": jwt(u["id"]), "token_type": "bearer", "expires_in": 3600, "expires_at": int(time.time()) + 3600,
            "refresh_token": "r", "user": {"id": u["id"], "email": u["email"], "aud": "authenticated", "role": "authenticated"}}

def run(pg, mode, me=None):
    state = {"posts": [], "assign": [], "pw": [], "invites": []}
    tickets = [{"id": 1, "title": "Printer kapot", "description": "", "status": "Open", "priority": "Hoog",
                "created_at": "2026-12-21T09:00:00+00:00", "created_by": ICT["id"], "updated_by": ADMIN["id"],
                "updated_at": "2026-12-21T10:00:00+00:00", "assigned_to": None}]
    def h(route):
        req = route.request; url = req.url; m = req.method
        if url.startswith(SB):
            if "/token" in url:
                body = json.loads(req.post_data)
                if body.get("password") != "goedwachtwoord1":
                    return route.fulfill(status=400, json={"error": "invalid_grant", "error_description": "Invalid login credentials", "msg": "Invalid login credentials"})
                return route.fulfill(json=session(me))
            if url.endswith("/auth/v1/user") and m == "PUT":
                state["pw"].append(json.loads(req.post_data)); return route.fulfill(json=session(me)["user"])
            if url.endswith("/auth/v1/user"): return route.fulfill(json=session(me)["user"])
            if "/logout" in url: return route.fulfill(status=204, body="")
            return route.fulfill(status=404, body="")
        path = url.split("http://app.test")[1].split("#")[0]
        if path == "/api/config":
            return route.fulfill(status=404, body="") if mode == "legacy" else route.fulfill(json={"auth": True, "supabaseUrl": SB, "supabaseAnonKey": "anon"})
        if path.startswith("/api/") and mode != "legacy":
            if not (req.headers.get("authorization") or "").startswith("Bearer "):
                return route.fulfill(status=401, json={"error": "Niet ingelogd"})
        if path == "/api/me": return route.fulfill(json=me)
        if path == "/api/health": return route.fulfill(json={"status": "online"})
        if path == "/api/users" and m == "GET": return route.fulfill(json=[ADMIN, ICT])
        if path == "/api/users" and m == "POST": state["invites"].append(json.loads(req.post_data)); return route.fulfill(status=201, json={"id": "x"})
        if path == "/api/tickets" and m == "GET": return route.fulfill(json=tickets)
        if path.endswith("/assign"): state["assign"].append(json.loads(req.post_data)); tickets[0]["assigned_to"] = json.loads(req.post_data)["assigned_to"]; return route.fulfill(json={})
        if path.startswith("/api/"): return route.fulfill(json={})
        if "/assets/" in path or path.endswith(".png"):
            ct = "text/javascript" if path.endswith(".js") else "text/css" if path.endswith(".css") else "image/png"
            return route.fulfill(path=dist + path, content_type=ct)
        return route.fulfill(path=dist + "/index.html", content_type="text/html")
    pg.route("**/*", h)
    return state

with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    # 1. CT 101-modus
    pg = b.new_page(viewport={"width": 1400, "height": 900}); pg.on("pageerror", lambda e: errs.append(str(e)))
    run(pg, "legacy"); pg.goto("http://app.test/"); pg.wait_for_timeout(1000)
    assert pg.get_by_text("Printer kapot").is_visible(); assert pg.get_by_role("button", name="Uitloggen").count() == 0
    assert pg.get_by_role("button", name="Gebruikers").count() == 0
    print("1 legacy ok"); pg.close()

    # 2. Beheerder logt in
    pg = b.new_page(viewport={"width": 1400, "height": 900}); pg.on("pageerror", lambda e: errs.append(str(e)))
    st = run(pg, "auth", ADMIN); pg.goto("http://app.test/"); pg.wait_for_timeout(1000)
    pg.screenshot(path=SHOTS + "login.png")
    pg.get_by_label("E-mailadres").fill("thijn@ictmyday.nl"); pg.get_by_label("Wachtwoord").fill("fout")
    pg.get_by_role("button", name="Inloggen").click(); pg.wait_for_timeout(800)
    assert pg.get_by_text("E-mailadres of wachtwoord klopt niet.").is_visible()
    pg.get_by_label("Wachtwoord").fill("goedwachtwoord1"); pg.get_by_role("button", name="Inloggen").click(); pg.wait_for_timeout(1200)
    assert pg.locator("header").get_by_text("Thijn Vennink").is_visible(); assert pg.get_by_text("Printer kapot").is_visible()
    assert pg.get_by_text("door Piet Jansen").is_visible(), pg.locator("[data-ticket-row]").inner_text()
    pg.get_by_label("Toegewezen aan, ticket 1").select_option(ICT["id"]); pg.wait_for_timeout(500)
    assert st["assign"][-1] == {"assigned_to": ICT["id"]}
    pg.screenshot(path=SHOTS + "dashboard_ingelogd.png")
    pg.get_by_role("button", name="Gebruikers").click(); pg.wait_for_timeout(500)
    pg.get_by_label("Naam").fill("Kees"); pg.get_by_label("E-mailadres").fill("kees@ictmyday.nl")
    pg.get_by_role("button", name="Uitnodiging versturen").click(); pg.wait_for_timeout(500)
    assert st["invites"][-1] == {"full_name": "Kees", "email": "kees@ictmyday.nl", "role": "ict"}
    assert pg.get_by_text("Uitnodiging verstuurd naar kees@ictmyday.nl.").is_visible()
    pg.screenshot(path=SHOTS + "gebruikers.png", full_page=True)
    pg.reload(); pg.wait_for_timeout(1200)
    assert pg.get_by_role("button", name="Uitloggen").is_visible(), "sessie blijft na herladen"
    pg.get_by_role("button", name="Uitloggen").click(); pg.wait_for_timeout(800)
    assert pg.get_by_role("heading", name="Inloggen").is_visible()
    print("2 beheerder ok"); pg.close()

    # 3. ICT-medewerker: geen Gebruikers
    pg = b.new_page(viewport={"width": 1400, "height": 900}); pg.on("pageerror", lambda e: errs.append(str(e)))
    run(pg, "auth", ICT); pg.goto("http://app.test/"); pg.wait_for_timeout(800)
    pg.get_by_label("E-mailadres").fill("piet@ictmyday.nl"); pg.get_by_label("Wachtwoord").fill("goedwachtwoord1")
    pg.get_by_role("button", name="Inloggen").click(); pg.wait_for_timeout(1200)
    assert pg.locator("header").get_by_text("ICT-medewerker").is_visible(); assert pg.get_by_role("button", name="Gebruikers").count() == 0
    print("3 ict ok"); pg.close()

    # 4. Uitnodigingslink
    pg = b.new_page(viewport={"width": 1400, "height": 900}); pg.on("pageerror", lambda e: errs.append(str(e)))
    st = run(pg, "auth", ICT); s = session(ICT)
    pg.goto(f"http://app.test/#access_token={s['access_token']}&expires_at={s['expires_at']}&expires_in=3600&refresh_token=r&token_type=bearer&type=invite")
    pg.wait_for_timeout(1500)
    pg.screenshot(path=SHOTS + "wachtwoord_kiezen.png")
    assert pg.get_by_role("heading", name="Welkom! Kies je wachtwoord").is_visible()
    pg.get_by_label("Nieuw wachtwoord").fill("goedwachtwoord1"); pg.get_by_label("Herhaal wachtwoord").fill("andersanders1")
    pg.get_by_role("button", name="Wachtwoord opslaan").click(); pg.wait_for_timeout(300)
    assert pg.get_by_text("De wachtwoorden zijn niet gelijk.").is_visible()
    pg.get_by_label("Herhaal wachtwoord").fill("goedwachtwoord1"); pg.get_by_role("button", name="Wachtwoord opslaan").click(); pg.wait_for_timeout(1200)
    assert st["pw"][-1]["password"] == "goedwachtwoord1", st["pw"]
    assert pg.locator("header").get_by_text("Piet Jansen").is_visible()
    print("4 invite ok"); pg.close()

    # 5. Verlopen link
    pg = b.new_page(viewport={"width": 1400, "height": 900}); pg.on("pageerror", lambda e: errs.append(str(e)))
    run(pg, "auth", ICT); pg.goto("http://app.test/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired")
    pg.wait_for_timeout(1000)
    assert pg.get_by_text("Deze link is verlopen of al gebruikt.", exact=False).is_visible()
    print("5 verlopen link ok")
    print("pagina-fouten:", errs)
    b.close()
