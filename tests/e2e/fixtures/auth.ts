import { test as base, expect, Page } from '@playwright/test'

/**
 * Signs in through the real login form as the E2E admin created in
 * global-setup.ts, then passes /admin/verify-device with ADMIN_2FA_CODE.
 * The dev server started by Playwright reads the same ADMIN_2FA_CODE, so the
 * value only has to match between the two, not the production one.
 */
export const test = base.extend<{ adminPage: Page }>({
  adminPage: async ({ page }, run, testInfo) => {
    const unavailable = process.env.E2E_ADMIN_UNAVAILABLE
    if (unavailable) {
      if (process.env.CI) throw new Error(`Admin E2E cannot run: ${unavailable}`)
      testInfo.skip(true, unavailable)
    }

    await page.goto('/login')
    await page.locator('input[name="email"]').fill(process.env.E2E_ADMIN_EMAIL!)
    await page.locator('input[name="password"]').fill(process.env.E2E_ADMIN_PASSWORD!)
    await page.locator('form button[type="submit"]').click()

    await page.waitForURL((url) => url.pathname.startsWith('/admin'), { timeout: 30_000 })

    if (page.url().includes('/admin/verify-device')) {
      const form = page.locator('form:has(input[name="code"])')
      await form.locator('input[name="code"]').fill(process.env.ADMIN_2FA_CODE || '123456')
      await form.locator('button[type="submit"]').click()
      await page.waitForURL((url) => !url.pathname.startsWith('/admin/verify-device'), {
        timeout: 30_000,
      })
    }

    await expect(page).toHaveURL(/\/admin(\/|$|\?)/)
    await run(page)
  },
})

export { expect }
