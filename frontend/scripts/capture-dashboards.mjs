import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/images');
const BASE = process.env.APP_URL ?? 'http://localhost:3000';

const users = {
  pharmacy: { email: 'owner@healthcare-pharmacy.com', password: 'Admin@12345' },
  supplier: { email: 'owner@medsupply.com', password: 'Admin@12345' },
};

async function loginAndScreenshot(locale, role) {
  const user = users[role];
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: locale === 'fr' ? 'fr-FR' : 'en-US',
  });
  const page = await context.newPage();
  try {
    console.log(`[${locale}/${role}] navigating to login`);
    await page.goto(`${BASE}/${locale}/portal/login`, { waitUntil: 'networkidle', timeout: 15000 });
    await page.waitForTimeout(1000);
    // Fill form - use generic selectors
    const emailInput = page.locator('input[type="email"]').first();
    const passInput = page.locator('input[type="password"]').first();
    await emailInput.fill(user.email);
    await passInput.fill(user.password);
    const submit = page.locator('button[type="submit"]').first();
    await submit.click();
    // Wait for dashboard
    await page.waitForURL(`**/${locale}/app/dashboard**`, { timeout: 15000 });
    await page.waitForTimeout(3000);
    await page.waitForLoadState('networkidle');
    // Ensure dashboard content loaded
    await page.waitForTimeout(2000);
    // Screenshot full page clipped to 1280x800 for marketing preview style
    const outFile = path.join(OUT_DIR, `dashboard-${role === 'pharmacy' ? (role === 'pharmacy' ? 'pharmacy' : 'supplier') : role}-${locale}.png`);
    // For home, we will reuse pharmacy dashboard later
    const targetFile = `dashboard-${role}-${locale}.png`;
    const outPath = path.join(OUT_DIR, targetFile);
    await page.screenshot({ path: outPath, fullPage: false });
    console.log(`saved ${targetFile} ${fs.statSync(outPath).size} bytes`);
    // Also for home, if pharmacy, also save home variant if not exists? We'll handle home separately
    if (role === 'pharmacy') {
      const homePath = path.join(OUT_DIR, `dashboard-home-${locale}.png`);
      // copy pharmacy as home if home doesn't differ - just ensure home exists by copying
      if (!fs.existsSync(homePath) || true) {
        // Take another screenshot of same page as home
        await page.screenshot({ path: homePath, fullPage: false });
        console.log(`saved dashboard-home-${locale}.png`);
      }
    }
  } catch (e) {
    console.error(`[${locale}/${role}] failed`, e.message);
    // Save whatever we have as error screenshot
    try {
      await page.screenshot({ path: path.join(OUT_DIR, `error-${locale}-${role}.png`), fullPage: true });
    } catch {}
  } finally {
    await browser.close();
  }
}

(async () => {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const locale of ['en', 'fr']) {
    for (const role of ['pharmacy', 'supplier']) {
      await loginAndScreenshot(locale, role);
    }
  }
  console.log('done');
})();
