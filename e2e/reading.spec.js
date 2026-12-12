import { expect, test } from '@playwright/test';

const expected = [
  ['doi:10.1145/2684195', 'https://doi.org/10.1145/2684195'],
  ['doi:10.1145/1030083.1030108', 'https://doi.org/10.1145/1030083.1030108'],
  ['Official source (no DOI)', 'https://people.math.harvard.edu/~ctm/home/text/others/shannon/entropy/entropy.pdf'],
  ['doi:10.1145/3339252.3341477', 'https://doi.org/10.1145/3339252.3341477'],
  ['doi:10.48550/arxiv.1306.2252', 'https://doi.org/10.48550/arxiv.1306.2252'],
];

test('Further reading is visible on initial load outside main in pinned order', async ({ page }) => {
  await page.goto('/crypto-lab-covert-channel-studio/');
  const section = page.locator('#lecture-reading');
  await expect(section).toBeVisible();
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  await expect(page.locator('main #lecture-reading')).toHaveCount(0);
  const links = section.locator('a');
  await expect(links).toHaveCount(expected.length);
  for (let index = 0; index < expected.length; index += 1) {
    await expect(links.nth(index)).toHaveText(expected[index][0]);
    await expect(links.nth(index)).toHaveAttribute('href', expected[index][1]);
  }
  await page.goto('/crypto-lab-covert-channel-studio/#challenge');
  await expect(section).toBeVisible();
});
