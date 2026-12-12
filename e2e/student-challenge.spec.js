import { expect, test } from '@playwright/test';

const HOME = '/crypto-lab-covert-channel-studio/';

async function enter(page) {
  await page.goto(`${HOME}#challenge`);
  await expect(page.locator('#challenge')).toBeVisible();
  await expect(page.locator('#student-code')).toBeVisible();
}

async function loadWorked(page) {
  const details = page.locator('#student-worked');
  if (!(await details.evaluate((element) => element.open))) await details.locator('> summary').click();
  await page.locator('#student-load-worked').click();
}

async function run(page, trials) {
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 180_000 });
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

test.describe.serial('Python timing Challenge', () => {
  test.describe.configure({ timeout: 240_000 });

  test('standard callout, final navigation entry, deep links, control order and immutable releases', async ({ page }) => {
    const runtimeRequests = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) runtimeRequests.push(request.url());
    });
    await page.goto(HOME);
    const callout = page.locator('.challenge-callout > a');
    await expect(callout).toHaveText('🎯 Challenge — write your own attack in Python and measure it →');
    await expect(page.locator('#nav .nav-link').last()).toHaveAttribute('data-section', 'challenge');
    await callout.click();
    await expect(page).toHaveURL(/#challenge$/);
    await expect(page.locator('#challenge h2')).toHaveText('Challenge');
    await expect(page.locator('.challenge-kind')).toHaveText('Distinguish');
    await expect(page.locator('.challenge-level')).toHaveText('Advanced');
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    await expect(page.locator('#challenge')).toHaveAttribute('data-pyodide-version', '314.0.8');
    await expect(page.locator('#student-code')).toHaveValue(/^def adversary\(oracle\) -> int:/);
    expect(await page.locator('[data-challenge-part]').evaluateAll((nodes) => nodes.map((node) => node.dataset.challengePart))).toEqual([
      'title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit',
    ]);
    await expect(page.locator('#student-python-kit a')).toHaveAttribute('href', 'covert-channel-studio-python-kit.zip');
    for (const legacy of ['student-adversary', 'attack-challenge']) {
      await page.goto(`${HOME}#${legacy}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.locator('#student-code')).toBeVisible();
    }
    expect(runtimeRequests).toEqual([]);
  });

  test('worked detector and constant control match independently derived ranges', async ({ page }) => {
    await enter(page);
    await loadWorked(page);
    const detectorWins = await run(page, 200);
    expect(detectorWins).toBeGreaterThanOrEqual(155);
    expect(detectorWins).toBeLessThanOrEqual(198);

    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    oracle.sample(None)\n    return 0\n');
    const controlWins = await run(page, 200);
    expect(controlWins).toBeGreaterThanOrEqual(70);
    expect(controlWins).toBeLessThanOrEqual(130);
  });

  test('wrong return, invalid oracle call, exception and timeout fail closed; a later run recovers', async ({ page }) => {
    await enter(page);
    for (const [source, message] of [
      ['def adversary(oracle) -> int:\n    return 2\n', 'must return the number 0 or 1'],
      ['def adversary(oracle) -> int:\n    oracle.sample(1)\n    return 0\n', 'Call sample(None)'],
      ["def adversary(oracle) -> int:\n    raise ValueError('student boom')\n", 'student boom'],
    ]) {
      await page.locator('#student-code').fill(source);
      await page.locator('#student-run').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
      await expect(page.locator('#student-state')).toContainText(message);
    }
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    while True:\n        pass\n');
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
    await expect(page.locator('#student-state')).toContainText('time limit');
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    oracle.sample(None)\n    return 0\n');
    const recovered = await run(page, 20);
    expect(recovered).toBeGreaterThanOrEqual(3);
    expect(recovered).toBeLessThanOrEqual(17);
  });
});
