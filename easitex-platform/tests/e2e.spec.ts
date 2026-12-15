import { expect, test, type Page } from '@playwright/test';

const PUBLIC_ROUTES = [
  '/',
  '/solutions',
  '/knowledge-hub',
  '/category/sustainability',
  '/climate-tech',
  '/sustainability-score',
  '/compliance-saas',
  '/polls',
  '/rss-feeds',
  '/about',
  '/faq',
  '/privacy',
  '/admin/login',
] as const;

function attachErrorListeners(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const dialogs: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });

  return { consoleErrors, pageErrors, dialogs };
}

test.describe('1. Route Crawl, HTTP 200, Assets & Console Health', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`loads ${route} cleanly without runtime or image errors`, async ({ page }) => {
      const { consoleErrors, pageErrors, dialogs } = attachErrorListeners(page);

      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response, `No HTTP response for ${route}`).not.toBeNull();
      expect(response!.status(), `Unexpected HTTP status on ${route}`).toBe(200);

      await page.waitForLoadState('networkidle').catch(() => null);

      const bodyText = (await page.locator('body').innerText()).trim();
      expect(bodyText.length).toBeGreaterThan(40);

      // Verify every visible image finishes loading with valid intrinsic dimensions.
      const brokenImages = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img'));
        return imgs
          .filter((img) => {
            const style = window.getComputedStyle(img);
            return style.display !== 'none' && style.visibility !== 'hidden';
          })
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.getAttribute('src') ?? '(missing src)');
      });

      expect(brokenImages, `Broken images on ${route}`).toEqual([]);
      expect(pageErrors, `Uncaught page errors on ${route}`).toEqual([]);
      expect(consoleErrors, `Browser console errors on ${route}`).toEqual([]);
      expect(dialogs, `Unexpected browser dialogs on ${route}`).toEqual([]);
    });
  }

  test('verifies internal navigation links on / resolve without 404/500', async ({ page, request }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const hrefs = await page.evaluate(() => {
      const anchors = Array.from(document.querySelectorAll('a[href^="/"]'));
      return Array.from(
        new Set(
          anchors
            .map((a) => a.getAttribute('href') ?? '')
            .map((href) => href.split('#')[0])
            .filter((href) => href && !href.startsWith('/admin')),
        ),
      );
    });

    expect(hrefs.length).toBeGreaterThan(3);
    for (const href of hrefs) {
      const res = await request.get(href);
      expect(res.status(), `Broken internal link ${href}`).toBeLessThan(400);
    }
  });
});

test.describe('2. Interactive Flows & Forms', () => {
  test('Knowledge Hub search input, ?q= handling, XSS safety, and category filters', async ({ page }) => {
    const { consoleErrors, pageErrors, dialogs } = attachErrorListeners(page);

    await page.goto('/knowledge-hub', { waitUntil: 'domcontentloaded' });
    const searchInput = page.locator('#hub-search');
    await expect(searchInput).toBeVisible();

    // Normal keyword
    await searchInput.fill('ESPR');
    await expect(page.getByText(/Showing \d+ articles?/i)).toBeVisible();

    // Empty query restores all
    await searchInput.fill('');
    await expect(page.getByText(/Showing \d+ articles?/i)).toBeVisible();

    // Special characters / XSS payload must not execute or crash
    const xssPayload = '<script>alert(1)</script>"\'<>';
    await searchInput.fill(xssPayload);
    await expect(searchInput).toHaveValue(xssPayload);

    // Category filter buttons
    await page.getByRole('button', { name: 'Sustainability', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sustainability', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'All', exact: true }).click();

    // Direct query-string navigation
    await page.goto('/knowledge-hub?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E', {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.locator('#hub-search')).toHaveValue('<script>alert(1)</script>');

    // Category route
    const catRes = await page.goto('/category/sustainability', { waitUntil: 'domcontentloaded' });
    expect(catRes?.status()).toBe(200);

    expect(dialogs).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Polls page renders active poll, submits a vote, and persists results state', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    await page.goto('/polls', { waitUntil: 'domcontentloaded' });
    const pollCard = page.locator('aside[aria-label="Reader Pulse Popular Poll"]');

    if ((await pollCard.count()) > 0) {
      const submitBtn = pollCard.getByRole('button', { name: /Submit Vote/i });
      if ((await submitBtn.count()) > 0 && (await submitBtn.isVisible())) {
        const firstOption = pollCard.locator('[role="radio"]').first();
        await firstOption.click();
        await expect(firstOption).toHaveAttribute('aria-checked', 'true');

        const voteResponsePromise = page.waitForResponse(
          (res) => res.url().includes('/api/poll/vote') && res.request().method() === 'POST',
        );
        await submitBtn.click();
        const voteRes = await voteResponsePromise;
        expect([200, 429]).toContain(voteRes.status());

        if (voteRes.status() === 200) {
          await expect(pollCard.getByText(/%/).first()).toBeVisible();
          await page.reload({ waitUntil: 'domcontentloaded' });
          await expect(pollCard.getByText(/%/).first()).toBeVisible();
        }
      } else {
        // Already in results view
        await expect(pollCard.getByText(/%/).first()).toBeVisible();
      }
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Footer newsletter validation and submission on /', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const footer = page.locator('footer');
    const emailInput = footer.locator('#newsletter-email');
    const submitBtn = footer.getByRole('button', { name: /Subscribe to Briefings/i });

    // Empty submission triggers client-side validation
    await submitBtn.click();
    await expect(footer.getByText(/Enter a valid email/i)).toBeVisible();

    // Invalid email triggers validation
    await emailInput.fill('not-an-email');
    await submitBtn.click();
    await expect(footer.getByText(/Enter a valid email/i)).toBeVisible();

    // Valid email triggers server action response cleanly
    await emailInput.fill('playwright-e2e@example.com');
    await submitBtn.click();
    await expect(footer.locator('[role="status"], [role="alert"]')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('WhatsApp contact topic selection on /about and demo modal on /solutions', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    await page.goto('/about', { waitUntil: 'domcontentloaded' });
    const scannerBtn = page.getByRole('button', { name: /Scanner Pilot/i });
    if ((await scannerBtn.count()) > 0) {
      await scannerBtn.click();
      const chatLink = page.locator('a[href^="https://wa.me/"]').first();
      await expect(chatLink).toHaveAttribute('href', /Scanner/i);
    }

    await page.goto('/solutions', { waitUntil: 'load' });
    await page.waitForLoadState('networkidle').catch(() => null);

    // Interactive industry applications tabs on /solutions
    const apparelTab = page.getByRole('tab', { name: 'Apparel Exporters' });
    await expect(apparelTab).toBeVisible();
    await apparelTab.click();
    await expect(apparelTab).toHaveAttribute('aria-selected', 'true');

    // Watch Product Demo modal opens and closes cleanly
    const demoBtn = page.getByRole('button', { name: /Watch Product Demo/i }).first();
    await expect(demoBtn).toBeVisible();
    await demoBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Close/i }).click();
    await expect(dialog).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Admin access control: /admin redirects unauthenticated users and /admin/login rejects invalid credentials', async ({
    page,
  }) => {
    const { pageErrors } = attachErrorListeners(page);

    // Direct access to /admin must redirect to /admin/login
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/admin\/login/);

    // Invalid login test (handle both configured Supabase 401 and unconfigured notice)
    const emailInput = page.locator('#a-email');
    if ((await emailInput.count()) > 0) {
      await emailInput.fill('unauthorized@example.com');
      await page.locator('#a-pw').fill('WrongPass123!');

      const loginRespPromise = page.waitForResponse(
        (res) => res.url().includes('/api/auth/login') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: /Sign In to Dashboard/i }).click();
      const loginResp = await loginRespPromise;
      expect([401, 403, 429, 503]).toContain(loginResp.status());
      await expect(page.locator('[role="alert"]')).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });

  test('Password recovery links on / and /admin/login render Set New Password form cleanly', async ({
    page,
  }) => {
    const { pageErrors } = attachErrorListeners(page);

    // 1. Recovery token landed on Site URL (/) redirects to /admin/login and shows Set New Password
    await page.goto('/#access_token=dummy-recovery-token-123456&type=recovery', {
      waitUntil: 'load',
    });
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole('heading', { name: 'Set New Password' })).toBeVisible();
    await expect(page.locator('#new-pw')).toBeVisible();
    await expect(page.locator('#confirm-pw')).toBeVisible();

    // 2. Expired recovery error hash displays clear recovery prompt
    await page.goto('/admin/login#error_description=Email+link+is+invalid+or+has+expired', {
      waitUntil: 'load',
    });
    await expect(page.locator('p[role="alert"]')).toContainText(/invalid or has expired/i);

    expect(pageErrors).toEqual([]);
  });
});

test.describe('3. Responsive & Mobile Layout Checks', () => {
  const LAYOUT_ROUTES = ['/', '/solutions', '/knowledge-hub'] as const;

  for (const viewport of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 375, height: 812 },
  ]) {
    for (const route of LAYOUT_ROUTES) {
      test(`${route} has zero horizontal overflow at ${viewport.name} (${viewport.width}x${viewport.height})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => null);

        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));

        expect(
          metrics.scrollWidth,
          `Horizontal overflow on ${route} at ${viewport.name}: scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth}`,
        ).toBeLessThanOrEqual(metrics.innerWidth);
      });
    }
  }

  test('Mobile navigation menu opens and closes cleanly at 375x812', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const toggleBtn = page.getByRole('button', { name: 'Toggle navigation menu' });
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();

    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(mobileNav).toBeVisible();
    await expect(mobileNav.getByRole('link', { name: /Knowledge Hub/i })).toBeVisible();

    await toggleBtn.click();
    await expect(mobileNav).toBeHidden();
  });
});
