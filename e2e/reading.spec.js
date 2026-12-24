import { expect, test } from '@playwright/test';

const expected = [
  ['doi:10.1145/362375.362389', 'https://doi.org/10.1145/362375.362389'],
  ['doi:10.1145/2684195', 'https://doi.org/10.1145/2684195'],
  ['doi:10.1145/1030083.1030108', 'https://doi.org/10.1145/1030083.1030108'],
  ['doi:10.1145/1315245.1315284', 'https://doi.org/10.1145/1315245.1315284'],
  ['Official source (no DOI)', 'https://people.math.harvard.edu/~ctm/home/text/others/shannon/entropy/entropy.pdf'],
  ['doi:10.1145/3339252.3341477', 'https://doi.org/10.1145/3339252.3341477'],
  ['doi:10.1007/10719724_5', 'https://doi.org/10.1007/10719724_5'],
  ['doi:10.48550/arxiv.1306.2252', 'https://doi.org/10.48550/arxiv.1306.2252'],
];

test('Further reading is visible on initial load outside main in pinned order', async ({ page }) => {
  await page.goto('/crypto-lab-covert-channel-studio/');
  const section = page.locator('#further-reading');
  await expect(section).toBeVisible();
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  await expect(page.locator('main #further-reading')).toHaveCount(0);
  const links = section.locator('a');
  await expect(links).toHaveCount(expected.length);
  for (let index = 0; index < expected.length; index += 1) {
    await expect(links.nth(index)).toHaveText(expected[index][0]);
    await expect(links.nth(index)).toHaveAttribute('href', expected[index][1]);
  }
  await page.goto('/crypto-lab-covert-channel-studio/#challenge');
  await expect(section).toBeVisible();
});

test('both Further reading addresses land on the list, under the header, with the open exhibit kept', async ({ page }) => {
  const section = page.locator('#further-reading');
  // The top of the section is on screen and not behind the sticky header.
  const landed = () => expect.poll(() => page.evaluate(() => {
    const top = document.getElementById('further-reading').getBoundingClientRect().top;
    const header = document.querySelector('.app-header').getBoundingClientRect().bottom;
    return top >= header && top < window.innerHeight;
  })).toBe(true);
  for (const address of ['lecture-reading', 'further-reading']) {
    // A fresh load each time: going from one fragment to another would only fire hashchange.
    await page.goto('about:blank');
    await page.goto(`/crypto-lab-covert-channel-studio/#${address}`);
    await expect(page).toHaveURL(/#further-reading$/);
    await expect(section).toBeInViewport();
    await landed();
  }
  // On an open page the exhibit the reader was on stays open.
  await page.locator('#nav .nav-link[data-section="dns"]').click();
  await expect(page).toHaveURL(/#dns$/);
  await page.evaluate(() => { window.location.hash = '#lecture-reading'; });
  await expect(page).toHaveURL(/#further-reading$/);
  await landed();
  await expect(page.locator('#main #sec-dns')).toBeVisible();
  // The strip still leads back to it, and the address says so.
  await page.locator('#nav .nav-link[data-section="dns"]').click();
  await expect(page).toHaveURL(/#dns$/);
  await expect(page.locator('#main #sec-dns')).toBeInViewport();
});
