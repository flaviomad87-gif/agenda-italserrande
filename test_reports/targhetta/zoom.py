import asyncio
from playwright.async_api import async_playwright
env = dict(l.strip().split("=", 1) for l in open("/app/frontend/.env") if "=" in l)
API = env["REACT_APP_BACKEND_URL"]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(f"{API}/login"); await pg.fill('[data-testid="login-email-input"]', "testuser+yr1777994990@italserrande.test"); await pg.fill('[data-testid="login-password-input"]', "TestPassword123!")
        await pg.click('[data-testid="login-submit-button"]'); await pg.wait_for_timeout(4000)
        await pg.goto(f"{API}/preventivi/407e4be5-741b-4d55-9e1c-7bcabc21c32e"); await pg.wait_for_timeout(3500)
        await pg.click('[data-testid="quote-tab-preview"]'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path="zoom1.png")
        await pg.click('[data-testid="quote-zoom-in"]'); await pg.click('[data-testid="quote-zoom-in"]'); await pg.wait_for_timeout(800)
        print(await pg.inner_text('[data-testid="quote-zoom-value"]'))
        await pg.screenshot(path="zoom2.png")
        print("errori:", errs); await b.close()
asyncio.run(main())
