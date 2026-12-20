const { test, expect } = require('@playwright/test');

test('Unitary home page loads', async ({ page }) => {
  const response = await page.goto('/');
  expect(response).not.toBeNull();
  expect(response.status()).toBe(200);
  await expect(page).toHaveTitle(/Unitary/i);
  await expect(page.locator('body')).toBeVisible();
  await expect(page.locator('main')).toBeAttached();
});

test('PWA manifest is available and declares standalone display', async ({ page, request }) => {
  await page.goto('/');
  const manifestPath = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestPath).toBeTruthy();

  const manifestResponse = await request.get(new URL(manifestPath, page.url()).toString());
  expect(manifestResponse.status()).toBe(200);

  const manifest = await manifestResponse.json();
  expect(manifest.name || manifest.short_name).toMatch(/Unitary/i);
  expect(manifest.display).toBe('standalone');
});

test('main stylesheet loads', async ({ page, request }) => {
  await page.goto('/');
  const stylesheetPath = await page.locator('link[rel="stylesheet"]').first().getAttribute('href');
  expect(stylesheetPath).toBeTruthy();

  const stylesheetResponse = await request.get(new URL(stylesheetPath, page.url()).toString());
  expect(stylesheetResponse.status()).toBe(200);
  expect(await stylesheetResponse.text()).toContain('body');
});
