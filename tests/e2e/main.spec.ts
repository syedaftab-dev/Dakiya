import { expect, test } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const SCREENS_DIR = path.resolve(process.cwd(), 'docs/screens');

test('main flow: signup -> upload CV -> confirm facts -> ranked people -> draft -> edit -> approve -> test-send -> pipeline -> screenshots', async ({
  page,
  request,
}) => {
  await fs.mkdir(SCREENS_DIR, { recursive: true });

  // 1. Landing page & basic accessibility assertions
  await page.goto('/');
  await page.waitForSelector('[data-testid="glaze-loader"]', { state: 'detached', timeout: 8000 });
  await expect(
    page.getByRole('heading', { name: 'Write to founders like you actually read their work.' })
  ).toBeVisible();
  await page.waitForTimeout(2100);
  await page.screenshot({ path: path.join(SCREENS_DIR, '01-landing.png'), fullPage: false });

  // 2. Sign up via modal
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Need an account? Sign up' }).click();
  await page.getByLabel('Full name').fill('Aarav Sharma');
  await page.getByLabel('Email (test-sends go here)').fill('aarav.e2e@iiitdm.ac.in');
  await page.getByLabel('Password').fill('dakiya-e2e-2026');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Aarav Sharma')).toBeVisible();

  // 3. Onboard: fill sample CV, parse, answer step 2, confirm & rank
  await page.goto('/onboard');
  await page.getByRole('button', { name: 'Fill sample student CV' }).click();
  await page.getByRole('button', { name: /Parse CV/ }).click();
  await expect(page.getByText('What Dakiya read')).toBeVisible();
  await expect(page.getByText(/Extracted \d+ facts/)).toBeVisible();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(SCREENS_DIR, '02-onboard.png'), fullPage: true });

  await page.getByRole('button', { name: 'Confirm facts & rank founders →' }).click();

  // 4. People table + slide-over profile
  await expect(page).toHaveURL(/\/people/);
  await expect(page.getByRole('heading', { name: 'Find the right people' })).toBeVisible();
  await expect(page.getByText(/ranked for your profile/)).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(SCREENS_DIR, '03-people.png'), fullPage: false });

  // Draft email for top ranked founder
  await page.getByRole('button', { name: 'Draft email' }).first().click();

  // 5. Review screen: verify grounded claim highlight & ungrounded claim block
  await expect(page).toHaveURL(/\/review/);
  await expect(page.getByText('✓ Every claim grounded in profile or verified startup data')).toBeVisible();
  await page.screenshot({ path: path.join(SCREENS_DIR, '04-review.png'), fullPage: true });

  // Edit letter to inject an invented company ("SpaceX") -> Approve must disable
  await page.getByRole('button', { name: 'Edit letter' }).click();
  const textarea = page.getByLabel('Edit email letter body');
  const originalBody = await textarea.inputValue();
  await textarea.fill(`${originalBody}\n\nI previously built rockets at SpaceX.`);
  await page.getByRole('button', { name: 'Save & re-verify grounding' }).click();

  await expect(page.getByText(/Not in your profile or theirs.*SpaceX/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeDisabled();

  // Restore grounded draft via Regenerate -> Approve & Test-send to self
  await page.getByRole('button', { name: 'Regenerate' }).click();
  await expect(page.getByText('✓ Every claim grounded in profile or verified startup data')).toBeVisible();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.getByText('Draft approved.')).toBeVisible();

  await page.getByRole('button', { name: 'Send test to me' }).click();
  await expect(page.getByText(/Test email (sent to|captured in local Mailpit)/)).toBeVisible();

  // Confirm fake SMTP server received ONLY the signed-in user's own email
  const inboxRes = await request.get('/api/test-smtp-inbox');
  const inbox = (await inboxRes.json()) as { messages: Array<{ rcptTo: string[] }> };
  expect(inbox.messages.length).toBeGreaterThanOrEqual(1);
  expect(inbox.messages[0]?.rcptTo).toEqual(['aarav.e2e@iiitdm.ac.in']);

  // 6. Pipeline status change
  await page.goto('/pipeline');
  await expect(page.getByRole('heading', { name: 'Track outreach' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark as sent' }).first().click();
  await expect(page.getByText('Open letter').first()).toBeVisible();
  await page.screenshot({ path: path.join(SCREENS_DIR, '05-pipeline.png'), fullPage: true });

  // 7. Public /method page
  await page.goto('/method');
  await expect(page.getByRole('heading', { name: 'Data & method' })).toBeVisible();
  await page.screenshot({ path: path.join(SCREENS_DIR, '06-method.png'), fullPage: true });
});
