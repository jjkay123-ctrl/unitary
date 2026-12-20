const { test, expect } = require('@playwright/test');

const accountA = {
  email: process.env.UNITARY_TEST_USER_A_EMAIL,
  password: process.env.UNITARY_TEST_USER_A_PASSWORD
};
const accountB = {
  email: process.env.UNITARY_TEST_USER_B_EMAIL,
  password: process.env.UNITARY_TEST_USER_B_PASSWORD
};

async function signIn(page, account) {
  await page.goto('/');
  await page.locator('#termsConsent').check();
  await page.locator('#openLogin').click();
  await page.locator('#email').fill(account.email);
  await page.locator('#password').fill(account.password);
  await page.locator('#submitBtn').click();
  await expect(page.locator('#appSection')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#username')).toHaveValue(/.+/, { timeout: 15000 });
}

test('two accounts can interact with a post and share it in private chat', async ({ browser, page }) => {
  test.skip(
    !accountA.email || !accountA.password || !accountB.email || !accountB.password,
    'Configure both Unitary test account emails and passwords in GitHub Actions secrets.'
  );

  const contextB = await browser.newContext();
  const pageA = page;
  const pageB = await contextB.newPage();

  try {
    await Promise.all([signIn(pageA, accountA), signIn(pageB, accountB)]);
    const usernameA = await pageA.locator('#username').inputValue();
    const usernameB = await pageB.locator('#username').inputValue();

    const postText = 'Automated two-account test post ' + Date.now();
    const commentText = 'Automated comment ' + Date.now();

    await pageA.locator('[data-section="profile"]').first().click();
    await pageA.locator('#postText').fill(postText);
    await pageA.locator('#createPostForm button[type="submit"]').click();
    await expect(pageA.locator('#dashboardStatus')).toContainText('Post published', { timeout: 15000 });

    await pageA.locator('[data-section="home"]').first().click();
    await expect(pageA.locator('#feedContainer')).toContainText(postText, { timeout: 15000 });

    await pageB.locator('[data-section="home"]').first().click();
    await pageB.locator('#refreshFeed').click();
    const postB = pageB.locator('#feedContainer article.post').filter({ hasText: postText }).first();
    await expect(postB).toBeVisible({ timeout: 15000 });

    await postB.locator('button[aria-label="Thumbs up"]').click();
    await expect(postB.locator('button[aria-label="Thumbs up"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 10000 });
    await postB.locator('input[placeholder="Write a comment…"]').fill(commentText);
    await postB.getByRole('button', { name: 'Comment' }).click();
    await expect(postB).toContainText(commentText);

    await pageA.locator('#refreshFeed').click();
    const postA = pageA.locator('#feedContainer article.post').filter({ hasText: postText }).first();
    await expect(postA).toBeVisible();
    // Account A should see the updated like count, but its own like state remains false because Account B liked the post.
    await expect(postA.locator('button[aria-label="Thumbs up"]')).toContainText('(1)', { timeout: 10000 });
    await expect(postA).toContainText(commentText);

    const dialogPromise = pageA.waitForEvent('dialog');
    await postA.getByRole('button', { name: 'Share privately' }).click();
    const dialog = await dialogPromise;
    await dialog.accept(usernameB);
    await expect(pageA.locator('#dashboardStatus')).toContainText('Post shared privately', { timeout: 15000 });

    await pageB.locator('[data-section="messages"]').first().click();
    await expect(pageB.locator('#conversationInbox')).toContainText('Shared a post', { timeout: 15000 });
    const accountAConversation = pageB.locator('#conversationInbox .dm-inbox-row').filter({ hasText: '@' + usernameA }).first();
    await expect(accountAConversation).toBeVisible();
    await accountAConversation.click();
    await expect(pageB.locator('#messagesContainer')).toContainText(postText, { timeout: 15000 });
    await pageB.getByRole('button', { name: 'View shared post' }).click();
    await expect(pageB.locator('#messagesContainer')).toContainText(commentText, { timeout: 10000 });

    await pageB.locator('#openGiftPicker').click();
    await pageB.locator('#giftPicker [data-gift="flower"]').click();
    await expect(pageB.locator('#messagesContainer')).toContainText('A flower', { timeout: 10000 });

    await pageA.locator('[data-section="messages"]').first().click();
    await expect(pageA.locator('#conversationInbox')).toContainText('A flower', { timeout: 15000 });
    const accountBConversation = pageA.locator('#conversationInbox .dm-inbox-row').filter({ hasText: '@' + usernameB }).first();
    await accountBConversation.click();
    await expect(pageA.locator('#messagesContainer')).toContainText('🌸', { timeout: 15000 });
    await expect(pageA.locator('#messagesContainer')).toContainText('Sent you a gift');
  } finally {
    await contextB.close();
  }
});
