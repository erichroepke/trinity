import { test, expect } from '@playwright/test'

// This spec uses a synthetic local session and mocked API responses. The
// regression is entirely in the document canvas, so it must not depend on a
// real administrator credential or mutate a live Trinity instance.
test.use({ storageState: { cookies: [], origins: [] } })

test.describe('Settings document background', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const payload = btoa(JSON.stringify({ mode: 'admin' }))
      localStorage.setItem('token', `test.${payload}.signature`)
      localStorage.setItem('auth0_user', JSON.stringify({
        username: 'admin',
        name: 'Admin',
        role: 'admin',
      }))
      localStorage.setItem('trinity-theme', 'dark')
    })

    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname
      const responses = {
        '/api/auth/mode': { email_auth_enabled: false },
        '/api/setup/status': { setup_completed: true },
        '/api/settings': [],
        '/api/users/me': { username: 'admin', name: 'Admin', role: 'admin' },
        '/api/agents': [],
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(responses[path] ?? {}),
      })
    })
  })

  test('@interactive dark canvas covers the bottom of a long Settings page', async ({ page }) => {
    await page.goto('/settings?tab=agents')
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

    // Regression: the Settings page's dark app shell ended before the browser
    // canvas, exposing a white strip at the bottom and during overscroll.
    // Found by /qa on 2026-07-28 from an operator-provided browser capture.
    await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(17, 24, 39)')
  })
})
