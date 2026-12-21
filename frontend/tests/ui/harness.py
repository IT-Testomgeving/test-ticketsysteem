"""Gedeelde hulp voor UI-tests tegen devserver.mjs (echte API + nagebootste Supabase)."""
import json, os, subprocess, sys, time, urllib.request
from contextlib import contextmanager
from playwright.sync_api import sync_playwright

FRONTEND = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = os.environ.get("SHOTS", "/tmp/ticket-shots/")
os.makedirs(SHOTS, exist_ok=True)
PASSWORD = "Welkom12345!"
USERS = {"admin": "thijn@ictmyday.nl", "ict": "piet@ictmyday.nl", "mw": "marie@ictmyday.nl"}


@contextmanager
def server(port=None):
    port = port or (5100 + (os.getpid() % 800))
    proc = subprocess.Popen(["node", "--experimental-test-module-mocks", "--no-warnings", "tests/helpers/devserver.mjs", str(port)],
                            cwd=FRONTEND, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    base = f"http://127.0.0.1:{port}"
    for _ in range(100):
        try:
            urllib.request.urlopen(base + "/__db"); break
        except Exception:
            time.sleep(0.1)
    try:
        yield base
    finally:
        proc.terminate()
        out = proc.communicate(timeout=5)[0]
        errors = [l for l in out.splitlines() if "Error" in l and "Realtime" not in l]
        if errors:
            print("SERVERLOG:", "\n".join(errors[:20]))


def db(base):
    return json.loads(urllib.request.urlopen(base + "/__db").read())


def log(base):
    return json.loads(urllib.request.urlopen(base + "/__log").read())


def login(page, base, who="admin"):
    page.goto(base + "/")
    page.get_by_label("E-mailadres").fill(USERS[who])
    page.get_by_label("Wachtwoord").fill(PASSWORD)
    page.get_by_role("button", name="Inloggen").click()
    page.get_by_role("button", name="Uitloggen").wait_for(timeout=5000)


CONSOLE = []


def _print_console_on_crash(kind, value, tb):
    if CONSOLE:
        print("--- browserconsole (laatste 40) ---")
        print("\n".join(CONSOLE[-40:]))
    sys.__excepthook__(kind, value, tb)


sys.excepthook = _print_console_on_crash


def new_page(browser, errors, width=1400, height=900):
    page = browser.new_page(viewport={"width": width, "height": height})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: CONSOLE.append(f"[{m.type}] {m.text}"))
    page.on("requestfailed", lambda r: CONSOLE.append(f"[requestfailed] {r.method} {r.url} {r.failure}"))
    page.on("dialog", lambda d: d.accept())
    return page


def api(page, method, path, body=None):
    """Roept de API aan met het token van de ingelogde gebruiker in de pagina."""
    return page.evaluate("""async ([method, path, body]) => {
        const key = Object.keys(localStorage).find(k => k.includes('auth-token'));
        const token = JSON.parse(localStorage.getItem(key)).access_token;
        const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                                      body: body ? JSON.stringify(body) : undefined });
        let data = null; try { data = await r.json() } catch {}
        return { status: r.status, data };
    }""", [method, path, body])


def launch():
    p = sync_playwright().start()
    return p, p.chromium.launch()


def patch(base, table, id=None, changes=None, insert=None):
    req = urllib.request.Request(base + "/__patch", data=json.dumps({"table": table, "id": id, "changes": changes, "insert": insert}).encode(), method="POST")
    urllib.request.urlopen(req).read()
