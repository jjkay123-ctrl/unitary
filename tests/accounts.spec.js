const { test, expect } = require('@playwright/test');

const accounts = [
  { name: 'test account A', email: process.env.UNITARY_TEST_USER_A_EMAIL, password: process.env.UNITARY_TEST_USER_A_PASSWORD },
  { name: 'test account B', email: process.env.UNITARY_TEST_USER_B_EMAIL, password: process.env.UNITARY_TEST_USER_B_PASSWORD },
];

for (const account of accounts) {
  test(`can sign in with ${account.name}`, async ({ page }) => {
    test.skip(!account.email || !account.password, 'Add this test account email and password as GitHub Actions secrets to enable the test.');

    await page.goto('/');
    await page.locator('#termsConsent').check();
    await page.locator('#openLogin').click();
    await expect(page.locator('#authSection')).toBeVisible();
    await page.locator('#email').fill(account.email);
    await page.locator('#password').fill(account.password);
    await page.locator('#submitBtn').click();
    await expect(page.locator('#appSection')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('#logoutBtn')).toBeVisible();
  });
}
