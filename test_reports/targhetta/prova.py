import asyncio
from playwright.async_api import async_playwright
env = dict(l.strip().split("=", 1) for l in open("/app/frontend/.env") if "=" in l)
API = env["REACT_APP_BACKEND_URL"]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 390, "height": 844}, accept_downloads=True)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(f"{API}/login"); await pg.fill('[data-testid="login-email-input"]', "testuser+yr1777994990@italserrande.test"); await pg.fill('[data-testid="login-password-input"]', "TestPassword123!")
        await pg.click('[data-testid="login-submit-button"]'); await pg.wait_for_timeout(4000)
        await pg.goto(f"{API}/documenti"); await pg.wait_for_timeout(3000); await pg.click('[data-testid="documenti-tab-pratica"]'); await pg.wait_for_timeout(1500)
        await pg.locator('[data-testid="zebra-prova"]').scroll_into_view_if_needed(); await pg.screenshot(path="prova_ui.png")
        await pg.select_option('[data-testid="zebra-prova-formato"]', "60x40")
        for tid, n in [("zebra-prova-pdf", "prova.pdf"), ("zebra-prova-zpl", "prova.zpl")]:
            async with pg.expect_download(timeout=60000) as dl: await pg.click(f'[data-testid="{tid}"]')
            await (await dl.value).save_as(n); await pg.wait_for_timeout(1000)
        print("errori:", errs); await b.close()
asyncio.run(main())
