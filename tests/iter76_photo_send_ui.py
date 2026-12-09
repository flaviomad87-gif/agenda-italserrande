# Iter76 UI: JobPhotos "Invia" (selection mode, navigator.share mock, download fallback, viewer send) + regression upload/delete
import asyncio, io, sys, time, uuid
from datetime import date
import requests
from PIL import Image
from playwright.async_api import async_playwright

ENV = dict(l.strip().split("=", 1) for l in open("/app/frontend/.env") if "=" in l)
API = ENV["REACT_APP_BACKEND_URL"].strip('"').rstrip("/")
FRONT = "http://localhost:3000"
KEY = ENV["REACT_APP_FIREBASE_API_KEY"].strip('"')
EXE = "/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux-arm64/chrome-headless-shell"
EMAIL = f"testuser+iter76{int(time.time())}{uuid.uuid4().hex[:6]}@italserrande.test"
PWD = "TestPassword123!"
SHOT = "/app/test_reports/screenshots"
R = {"pass": 0, "fail": []}
sel = lambda t: f'[data-testid="{t}"]'

INIT = """
window.__shareMode = 'share'; window.__shared = []; window.__canShareCalls = 0;
Object.defineProperty(Navigator.prototype, 'canShare', {configurable: true, value: function(d){ window.__canShareCalls++; return window.__shareMode === 'share' && !!(d && d.files && d.files.length); }});
Object.defineProperty(Navigator.prototype, 'share', {configurable: true, value: function(d){ window.__shared.push((d.files||[]).map(f => ({name: f.name, type: f.type, size: f.size}))); return Promise.resolve(); }});
"""


def ok(name, cond, extra=""):
    if cond: R["pass"] += 1
    else: R["fail"].append(f"{name} {extra}")
    print(("PASS " if cond else "FAIL ") + name, str(extra)[:300], flush=True)


def jpg(path, color):
    Image.new("RGB", (800, 600), color).save(path, "JPEG")
    return path


async def run(viewport, label, h, cid, files):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=EXE)
        ctx = await b.new_context(viewport=viewport, service_workers="block", accept_downloads=True)
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        errs, downloads = [], []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        page.on("download", lambda d: downloads.append(d.suggested_filename))
        try:
            await page.goto(FRONT + "/login")
            await page.fill(sel("login-email-input"), EMAIL)
            await page.fill(sel("login-password-input"), PWD)
            await page.click(sel("login-submit-button"))
            await page.wait_for_timeout(4000)
            await page.goto(FRONT + "/agenda")
            await page.wait_for_selector(sel(f"client-card-{cid}"), timeout=15000)
            await page.click(sel(f"client-card-{cid}"))
            await page.wait_for_selector(sel("job-photos-section"), timeout=10000)
            await page.wait_for_timeout(1500)
            before = await page.locator('[data-testid^="job-photo-thumb-"]').count()
            if label == "mobile":
                ok(f"{label}: no Invia with 0 photos", before > 0 or await page.locator(sel("job-photos-send-button")).count() == 0)
                # upload 3 photos
                await page.set_input_files(sel("job-photos-gallery-input"), files)
                await page.wait_for_function("document.querySelectorAll('[data-testid^=job-photo-thumb-]').length >= 3", timeout=30000)
                await page.wait_for_function("document.querySelectorAll('[data-testid=job-photo-uploading]').length == 0", timeout=30000)
            n = await page.locator('[data-testid^="job-photo-thumb-"]').count()
            ok(f"{label}: thumbs present", n >= 3, n)
            await page.wait_for_function("[...document.querySelectorAll('[data-testid^=job-photo-thumb-]')].every(b => b.querySelector('img'))", timeout=20000)
            ok(f"{label}: Invia button visible", await page.locator(sel("job-photos-send-button")).is_visible())
            # enter selection mode
            await page.locator(sel("job-photos-send-button")).scroll_into_view_if_needed()
            await page.click(sel("job-photos-send-button"))
            bar = page.locator(sel("job-photos-select-bar"))
            ok(f"{label}: select bar visible", await bar.is_visible())
            txt = await bar.inner_text()
            ok(f"{label}: all preselected text", f"{n} scelte" in txt and "Tocca le foto da inviare" in txt, txt)
            checks = await page.locator('[data-testid^="job-photo-thumb-"] .lucide-check').count()
            ok(f"{label}: check marks on all", checks == n, checks)
            await page.screenshot(path=f"{SHOT}/i76_{label}_select.jpg", quality=40, full_page=False)
            thumbs = page.locator('[data-testid^="job-photo-thumb-"]')
            await thumbs.nth(0).click()
            ok(f"{label}: tap deselects (count n-1)", f"{n-1} scelte" in await bar.inner_text(), await bar.inner_text())
            ok(f"{label}: tap doesn't open viewer", await page.locator(sel("job-photo-viewer")).count() == 0)
            cls = await thumbs.nth(0).get_attribute("class")
            ok(f"{label}: deselected thumb dimmed", "opacity-50" in cls)
            await thumbs.nth(0).click()
            ok(f"{label}: tap reselects", f"{n} scelte" in await bar.inner_text())
            # deselect all -> disabled
            for i in range(n):
                await thumbs.nth(i).click()
            ok(f"{label}: 0 scelte -> send disabled", await page.locator(sel("job-photos-select-send")).is_disabled(), await bar.inner_text())
            await page.click(sel("job-photos-select-cancel"))
            ok(f"{label}: Annulla exits", await bar.count() == 0)
            await thumbs.nth(0).click()
            vis = await page.locator(sel("job-photo-viewer")).count()
            ok(f"{label}: after cancel tap opens viewer", vis == 1)
            if vis:
                await page.click(sel("job-photo-close"))
                await page.wait_for_timeout(400)
            # share mode: send 2 of n
            await page.click(sel("job-photos-send-button"))
            await thumbs.nth(n - 1).click()
            await page.click(sel("job-photos-select-send"))
            await page.wait_for_timeout(500)
            shared = await page.evaluate("window.__shared")
            ok(f"{label}: navigator.share called once", len(shared) == 1, shared)
            if shared:
                names = [f["name"] for f in shared[0]]
                exp = [f"foto-test-mario-rossi-{i+1}.jpg" for i in range(n - 1)]
                ok(f"{label}: share file names", names == exp, names)
                ok(f"{label}: share file types jpeg", all(f["type"] == "image/jpeg" and f["size"] > 1000 for f in shared[0]), shared[0])
            ok(f"{label}: select bar closed after send", await bar.count() == 0)
            # viewer send single photo
            await thumbs.nth(1).click()
            await page.wait_for_selector(sel("job-photo-viewer"))
            ok(f"{label}: viewer send btn visible", await page.locator(sel("job-photo-send")).is_visible())
            await page.screenshot(path=f"{SHOT}/i76_{label}_viewer.jpg", quality=40, full_page=False)
            bs = await page.locator(sel("job-photo-send")).bounding_box()
            bd = await page.locator(sel("job-photo-delete")).bounding_box()
            ok(f"{label}: send next to delete, no overlap", bs and bd and abs(bs["y"] - bd["y"]) < 2 and bs["x"] + bs["width"] <= bd["x"], (bs, bd))
            await page.click(sel("job-photo-send"))
            await page.wait_for_timeout(400)
            shared = await page.evaluate("window.__shared")
            ok(f"{label}: viewer send shares 1 file", len(shared) == 2 and len(shared[1]) == 1 and shared[1][0]["name"] == "foto-test-mario-rossi-1.jpg", shared[-1:])
            ok(f"{label}: viewer still open after send", await page.locator(sel("job-photo-viewer")).count() == 1)
            c1 = await page.locator(sel("job-photo-counter")).inner_text()
            await page.click(sel("job-photo-next"))
            c2 = await page.locator(sel("job-photo-counter")).inner_text()
            await page.click(sel("job-photo-prev"))
            c3 = await page.locator(sel("job-photo-counter")).inner_text()
            ok(f"{label}: arrows work", c1 != c2 and c3 == c1, (c1, c2, c3))
            # fallback download
            await page.click(sel("job-photo-close"))
            await page.wait_for_timeout(400)
            await page.evaluate("window.__shareMode='none'")
            await page.click(sel("job-photos-send-button"))
            await page.click(sel("job-photos-select-send"))
            await page.wait_for_timeout(2500)
            ok(f"{label}: fallback downloads", sorted(downloads) == [f"foto-test-mario-rossi-{i+1}.jpg" for i in range(n)], downloads)
            toast = await page.locator("[data-sonner-toast]").all_inner_texts()
            ok(f"{label}: toast N foto scaricate", any(f"{n} foto scaricate" in t for t in toast), toast)
            ok(f"{label}: share not called in fallback", len(await page.evaluate("window.__shared")) == 2)
            if label == "desktop":
                # delete regression via viewer
                await thumbs.nth(0).click()
                await page.wait_for_selector(sel("job-photo-viewer"))
                await page.click(sel("job-photo-delete"))
                await page.wait_for_timeout(1500)
                n2 = await page.locator('[data-testid^="job-photo-thumb-"]').count()
                ok(f"{label}: delete via viewer", n2 == n - 1, n2)
                api_n = len(requests.get(f"{API}/api/clients/{cid}/photos", headers=h).json())
                ok(f"{label}: delete persisted", api_n == n - 1, api_n)
            await page.screenshot(path=f"{SHOT}/i76_{label}_end.jpg", quality=40, full_page=False)
            ok(f"{label}: no page errors", not errs, errs)
        except Exception as e:
            ok(f"{label}: exception", False, repr(e))
            await page.screenshot(path=f"{SHOT}/i76_{label}_err.jpg", quality=40, full_page=False)
        await b.close()


async def main():
    j = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signUp?key={KEY}", json={"email": EMAIL, "password": PWD, "returnSecureToken": True}).json()
    h = {"Authorization": "Bearer " + j["idToken"]}
    c = requests.post(f"{API}/api/clients", headers=h, json={"date": date.today().isoformat(), "name": "TEST_Mario Rossi"}).json()
    cid = c["id"]
    files = [jpg(f"/tmp/i76_{i}.jpg", col) for i, col in enumerate(["red", "green", "blue"])]
    try:
        await run({"width": 390, "height": 844}, "mobile", h, cid, files)
        await run({"width": 1920, "height": 1080}, "desktop", h, cid, files)  # existing photos after reload
    finally:
        for ph in requests.get(f"{API}/api/clients/{cid}/photos", headers=h).json():
            requests.delete(f"{API}/api/photos/{ph['id']}", headers=h)
        d = requests.delete(f"{API}/api/clients/{cid}", headers=h)
        print("cleanup client", d.status_code, "photos left", len(requests.get(f"{API}/api/clients/{cid}/photos", headers=h).json()) if d.status_code < 300 else "?")
    print(f"\nPASSED {R['pass']} FAILED {len(R['fail'])}")
    for f in R["fail"]: print(" -", f)


asyncio.run(main())
