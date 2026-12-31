import { expect, test } from '@playwright/test';

// The suite runs against `vite preview` of the production build, so this checks
// what the deployed page requests: the carrier must come from an asset the build
// emitted (hashed), never from a source-tree path the build does not contain.
test('the Steganography exhibit loads its sample carrier from the built asset', async ({ page }) => {
  const carriers = [];
  page.on('response', (response) => {
    if (/sample-cover-image/.test(response.url())) carriers.push(response);
  });
  await page.goto('/crypto-lab-covert-channel-studio/#stego');
  const section = page.locator('#sec-stego');
  await expect(section).toBeVisible();
  await expect(section.locator('canvas, img').first()).toBeVisible();
  await expect(section).not.toContainText('Could not load a carrier image.');
  expect(carriers.length).toBeGreaterThan(0);
  for (const response of carriers) {
    expect(response.url(), 'carrier must be the hashed build output').toMatch(/\/assets\/sample-cover-image-[\w-]+\.png$/);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/png');
  }
});

test('the noisy optical and cache trade-offs list BSC capacity apart from the structural maximum', async ({ page }) => {
  for (const channel of ['physical', 'cache']) {
    await page.goto(`/crypto-lab-covert-channel-studio/#${channel}`);
    const rows = page.locator('.cap-breakdown .cap-row');
    await expect(rows.first()).toBeVisible();
    const values = await rows.evaluateAll((els) => Object.fromEntries(els.map((row) => [
      row.querySelector('.cap-label').textContent,
      parseFloat(row.querySelector('.cap-val').textContent),
    ])));
    expect(Object.keys(values), channel).toEqual(['Theoretical', 'Raw throughput', 'Effective goodput', 'Modelled BSC capacity']);
    expect(values.Theoretical, channel).toBeGreaterThanOrEqual(values['Raw throughput']);
    expect(values['Raw throughput'], channel).toBeGreaterThanOrEqual(values['Effective goodput']);
    expect(values['Modelled BSC capacity'], channel).toBeLessThanOrEqual(values['Raw throughput']);
  }
});
