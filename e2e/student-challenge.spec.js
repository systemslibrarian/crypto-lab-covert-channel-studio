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
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.28.1');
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
      ['def adversary(oracle) -> int:\n    oracle.sample(1)\n    return 0\n', 'Call oracle.sample(None), with None and nothing else.'],
      ['def adversary(oracle) -> int:\n    oracle.sample()\n    return 0\n', 'Call oracle.sample(None), with None and nothing else.'],
      ['def adversary(oracle) -> int:\n    oracle.sample(None)\n    try:\n        oracle.sample(None)\n    except Exception:\n        pass\n    return 1\n', 'This game allows one oracle.sample(None) call.'],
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

  test('programs without the timing idea stay at chance, and the sample shows only trace, unit and length', async ({ page }) => {
    await enter(page);
    // A clean gap was -mean * ln(k / 2^32) for a whole number k; rounding to 0.1 ms removes that grid.
    const grid = [
      'import math',
      'def adversary(oracle) -> int:',
      '    trace = oracle.sample(None)["trace"]',
      '    for mean in (120, 180, 240):',
      '        hits = sum(abs(v - round(v)) < 1e-3 for v in (math.exp(-g / mean) * 2**32 for g in trace[:20]))',
      '        if hits >= 10:',
      '            return 0',
      '    return 1',
      '',
    ].join('\n');
    // The covert message is fresh random bits, not the lab's fixed HELLO WORLD.
    const knownMessage = [
      'BITS = [(b >> s) & 1 for b in b"HELLO WORLD" for s in range(7, -1, -1)]',
      'def adversary(oracle) -> int:',
      '    trace = oracle.sample(None)["trace"]',
      '    decoded = [1 if g >= 200 else 0 for g in trace]',
      '    return 1 if sum(a != b for a, b in zip(decoded, BITS)) <= 12 else 0',
      '',
    ].join('\n');
    for (const source of [grid, knownMessage]) {
      await page.locator('#student-code').fill(source);
      // 100 games at p = 0.5: five standard deviations is 25 wins.
      const wins = await run(page, 100);
      expect(wins).toBeGreaterThanOrEqual(25);
      expect(wins).toBeLessThanOrEqual(75);
    }
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    view = oracle.sample(None)\n    assert sorted(view) == ["length", "trace", "unit"], sorted(view)\n    assert len(view["trace"]) == view["length"] == 88\n    assert all(round(g * 10) / 10 == g for g in view["trace"])\n    return 0\n');
    await run(page, 10);
  });

  test('the program and its results stay when the student visits another section', async ({ page }) => {
    await enter(page);
    const source = 'def adversary(oracle) -> int:\n    oracle.sample(None)\n    return 1  # my own program\n';
    await page.locator('#student-code').fill(source);
    await run(page, 10);
    await page.locator('#nav .nav-link[data-section="timing"]').click();
    await expect(page.locator('#main #sec-timing')).toBeVisible();
    await page.locator('#nav .nav-link[data-section="challenge"]').click();
    await expect(page.locator('#student-code')).toHaveValue(source);
    await expect(page.locator('#student-completed')).toHaveText('10');
  });

  test('a shared link opened over the student\'s own program offers itself and replaces nothing', async ({ page }) => {
    await enter(page);
    await loadWorked(page);
    const worked = await page.locator('#student-code').inputValue();
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').inputValue();
    const source = 'def adversary(oracle) -> int:\n    oracle.sample(None)\n    return 1  # my own program\n';
    await page.locator('#student-code').fill(source);
    // From another section too: the link opens the Challenge, and the panel it finds is the student's.
    await page.locator('#nav .nav-link[data-section="timing"]').click();
    await expect(page.locator('#main #sec-timing')).toBeVisible();
    await page.evaluate((hash) => { window.location.hash = hash; }, new URL(link).hash);
    await expect(page.locator('#student-share-status')).toContainText('Your own program is still in the editor');
    await expect(page.locator('#student-code')).toHaveValue(source);
    await page.locator('#student-share-load').click();
    await expect(page.locator('#student-code')).toHaveValue(worked);
  });

  test('after the browser left the page and came back, opening the section gives a panel that runs', async ({ page }) => {
    await enter(page);
    // Back can restore the same page after pagehide, which shuts the runner down for good.
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    await page.locator('#nav .nav-link[data-section="timing"]').click();
    await expect(page.locator('#main #sec-timing')).toBeVisible();
    await page.locator('#nav .nav-link[data-section="challenge"]').click();
    await expect(page.locator('#student-code')).toBeVisible();
    await run(page, 10);
  });

  test('coming back with the Challenge open gives a panel that runs, with the student\'s program in it', async ({ page }) => {
    await enter(page);
    const source = 'def adversary(oracle) -> int:\n    oracle.sample(None)\n    return 1  # my own program\n';
    await page.locator('#student-code').fill(source);
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await expect(page.locator('#student-code')).toHaveCount(1);
    await expect(page.locator('#student-code')).toHaveValue(source);
    await run(page, 10);
  });
});
