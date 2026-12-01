import asyncio, os, requests, json
from playwright.async_api import async_playwright
env = dict(l.strip().split("=", 1) for l in open("/app/frontend/.env") if "=" in l)
API, KEY = env["REACT_APP_BACKEND_URL"], env["REACT_APP_FIREBASE_API_KEY"]
EMAIL, PW = "testuser+yr1777994990@italserrande.test", "TestPassword123!"
OUT = "/app/test_reports/targhetta"
tok = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}", json={"email": EMAIL, "password": PW, "returnSecureToken": True}).json()["idToken"]
H = {"Authorization": f"Bearer {tok}"}
body = {"kind": "pratica", "cliente": "Mario Rossi", "indirizzo": "Via Appia Nuova 100", "data": "2026-11-27",
        "fields": {"tipo_chiusura": "avvolgibile", "comune": "Roma", "modello": "Serranda a stecche cieche zincate", "larghezza": "3000", "altezza": "2800",
                   "alimentazione": "230 V ~ 50 Hz", "anno_installazione": "2026", "motore": "ACM", "uso": "privato"}}
doc = requests.post(f"{API}/api/documenti", json=body, headers=H).json()
did = doc["id"]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1400, "height": 900}, accept_downloads=True)
        await pg.goto(f"{API}/login"); await pg.fill('[data-testid="login-email-input"]', EMAIL); await pg.fill('[data-testid="login-password-input"]', PW)
        await pg.click('[data-testid="login-submit-button"]'); await pg.wait_for_timeout(4000)
        await pg.goto(f"{API}/documenti"); await pg.wait_for_timeout(3000)
        await pg.click('[data-testid="documenti-tab-pratica"]'); await pg.wait_for_timeout(2000)
        await pg.click(f'[data-testid="documento-row-{did}"]'); await pg.wait_for_timeout(2500)
        for tid, name in [("zebra-pdf", "etichetta.pdf"), ("zebra-zpl", "etichetta.zpl")]:
            async with pg.expect_download(timeout=60000) as dl:
                await pg.click(f'[data-testid="{tid}"]')
            await (await dl.value).save_as(f"{OUT}/{name}")
            await pg.wait_for_timeout(1500)
        await b.close()
try:
    asyncio.run(main())
finally:
    requests.delete(f"{API}/api/documenti/{did}", headers=H)
