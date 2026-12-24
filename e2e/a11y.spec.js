/**
 * The browser gate: what only a real browser can tell us.
 *
 * test/a11y.test.js already renders all 24 views under a DOM shim and holds a
 * lot of structure — accessible names, focusable scrollers, heading outline,
 * live regions. It runs with zero dependencies and it stays. What it cannot do,
 * because there is no browser in it:
 *
 *   1. Prove the page BOOTS. index.html carries a `<meta>` CSP whose script,
 *      worker and connection boundaries are pinned by test/csp.test.js; only a
 *      browser proves the browser agrees. A mistake in that policy can refuse
 *      `js/app.js` or the isolated Python worker,
 *      leaving a page that looks fine to every Node test and is blank to every
 *      visitor. Nothing in this repository could see that before.
 *   2. Run axe-core. The shim has no layout, no cascade and no accessibility
 *      tree, so colour contrast against the real stylesheets, ARIA validity,
 *      landmark structure and name-from-content are all out of its reach.
 *   3. Exercise the hash router by clicking, with the real event loop, and see
 *      whether an uncaught exception lands anywhere along the way.
 *
 * So: boot the real page, walk all 25 sections through the exhibit strip the way a
 * visitor does, and scan each rendered section with axe-core for WCAG 2.0 and
 * 2.1 A/AA — while watching the console and `pageerror` the whole time.
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { VIEW_MODULES } from '../test/view-registry.js';

/** The section list is not restated here: it comes from the registry every
 *  Node gate already shares, so a new section is covered by this gate too the
 *  moment it is registered, and the nav/registry parity check below turns
 *  "registered but not navigable" into a failure. */
const SECTION_IDS = Object.keys(VIEW_MODULES);

const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Collect everything the browser complains about. CSP refusals arrive as
 * console errors ("Refused to execute inline script because it violates..."),
 * never as exceptions, which is exactly why they go unnoticed.
 */
function watchForTrouble(page) {
  const trouble = [];
  page.on('console', (message) => {
    if (message.type() === 'error') trouble.push(`console.error: ${message.text()}`);
  });
  page.on('pageerror', (error) => trouble.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => {
    trouble.push(`requestfailed: ${request.url()} (${request.failure()?.errorText})`);
  });
  return trouble;
}

/** Readable one-liners for whatever axe found. */
function describeViolations(label, violations) {
  return violations.map((violation) => [
    `${label}: ${violation.id} (${violation.impact}) — ${violation.help}`,
    ...violation.nodes.map((node) => `    ${node.target.join(' ')}`),
  ].join('\n')).join('\n');
}

/**
 * Scan the SETTLED sidebar, not a sidebar mid-transition.
 *
 * `.nav-link` transitions its background over --dur-fast, so for ~120ms after
 * a route change the link that was current still carries its 14%-accent fill
 * while its `.nav-index` has already snapped back to --text-faint. At the top
 * of the fade that pairing measures 4.2925:1 against the pixel actually painted
 * behind it — under the 4.5:1 minimum — and axe catches it or misses it
 * depending on how fast the machine is. The state is real but transient and
 * belongs to no settled view, so waiting it out is the difference between a
 * gate and a coin toss. Only the sidebar's own animations are awaited: the
 * exhibit has long decorative ones (.sr-dot runs 2.4s x3) that would otherwise
 * dominate the run.
 *
 * This comment said 4.45:1 until the finding was re-measured on 2026-11-16.
 * That figure composites the fill over the bare --bg token; the painted
 * backdrop also carries body::before's two radial gradients, which take the
 * real ratio down to 4.2925:1 — below 4.5:1 for the first ~6ms of the 120ms
 * transition, which is one painted frame. ACCESSIBILITY.md records the
 * measurement, how it was sampled, and why the frame is being carried rather
 * than designed out.
 *
 * The exhibit strip replaced that sidebar on 2026-12-23 and its cells have no
 * transition, so there is nothing left to wait for and this returns at once. It
 * stays so that a transition added to the strip later cannot bring the coin
 * toss back.
 */
async function navTransitionsSettled(page) {
  await page.waitForFunction(() => [...document.querySelectorAll('#nav .nav-link')]
    .flatMap((link) => link.getAnimations())
    .every((animation) => animation.playState !== 'running'));
}

test('the exhibit boots in a real browser under its own Content-Security-Policy', async ({ page }) => {
  const trouble = watchForTrouble(page);

  await page.goto('/crypto-lab-covert-channel-studio/');

  // js/app.js is an ES module loaded by `<script type="module">`. If the CSP
  // refused it, or it threw, #nav stays empty and #main never gets a section.
  await expect(page.locator('#nav .nav-link').first()).toBeVisible();
  await expect(page.locator('#main .section')).toHaveCount(1);
  await expect(page.locator('#main #sec-overview')).toBeVisible();
  await expect(page.locator('#footer')).not.toBeEmpty();
  await expect(page.locator('#header-controls #seed-input')).toHaveValue('crypto-lab');

  // The hashed inline script is the ONLY thing that writes this key. Reading it
  // back is the one assertion available anywhere in this repository that says
  // a browser accepted the sha256 in the policy, not just that the hash in the
  // file matches the file.
  await expect.poll(() => page.evaluate(() => {
    try { return localStorage.getItem('theme'); } catch { return 'unreadable'; }
  })).toBe('dark');

  // Every registered view must be reachable from the sidebar, and the sidebar
  // must not offer anything that is not registered.
  const navIds = await page.locator('#nav .nav-link').evaluateAll(
    (links) => links.map((link) => link.dataset.section),
  );
  // Sorted: the strip numbers sections for reading, the registry lists them
  // for loading, and the two orders are allowed to differ. Membership is not.
  expect([...navIds].sort()).toEqual([...SECTION_IDS].sort());

  expect(trouble, 'the page must boot with a clean console').toEqual([]);
});

test('every section passes axe-core WCAG 2.0/2.1 A+AA as the sidebar renders it', async ({ page }) => {
  /**
   * This one test, not the config, and not the other six.
   *
   * It clicks through 25 sections and runs a full axe-core scan on each, which
   * is far and away the longest thing in this file — the other six finish in
   * 0.2s to 3s. Against Playwright's 30s default that left single-figure
   * seconds of headroom, and a timeout here reads as "the exhibit has an
   * accessibility violation" when it means "the runner was busy".
   *
   * Sized from CI, because CI is the quiet runner. Every green `main` run that
   * contains this test, newest first, with the duration the `list` reporter
   * printed for it:
   *
   *     17.0s   run 43858440828   39b6e19
   *     18.8s   run 43857519473   04c0d93
   *     19.4s   run 43854394081   923a98e
   *     21.3s   run 43848372208   927f1ef   <-- governs
   *
   * Four runs, not five: the test was added in 170dcc0 and merged as 927f1ef,
   * so that is every green main run there has ever been for it. CI max 21.3s,
   * from run 43848372208. 2 x 21.3s = 42.6s, rounded up to the next 500ms:
   *
   *     43000ms, a 2.02x margin on the slowest run CI has recorded.
   *
   * Two caveats, because the figures should not be read as tighter than they
   * are. The reporter prints 0.1s resolution at this scale (`21.3s`; it only
   * prints whole milliseconds under 1s, as in `261ms`), so the max is 21.3s
   * +/- 0.05s, not a millisecond figure. And `pull_request` runs of the same
   * commits have gone as high as 23.6s on the same hardware — they are not
   * `main` runs so they do not enter the calculation, but 43000ms is still
   * 1.82x that figure, so the margin holds either way.
   */
  test.setTimeout(43_000);

  const trouble = watchForTrouble(page);
  await page.goto('/crypto-lab-covert-channel-studio/');
  await expect(page.locator('#main #sec-overview')).toBeVisible();

  const failures = [];

  for (const id of SECTION_IDS) {
    // Click, rather than set location.hash: the click path is the one visitors
    // take, and it is the path that runs the store subscriber and the focus
    // move in app.js renderSection().
    await page.locator(`#nav .nav-link[data-section="${id}"]`).click();
    const sectionSelector = id === 'challenge' ? '#main #challenge' : `#main #sec-${id}`;
    await expect(page.locator(sectionSelector)).toBeVisible();

    // The route is what it claims to be, in the URL and in the sidebar.
    expect(new URL(page.url()).hash.replace(/^#/, '').split('?')[0], `hash after clicking ${id}`).toBe(id);
    await expect(
      page.locator('#nav .nav-link[aria-current="page"]'),
      `exactly one sidebar link is current on ${id}`,
    ).toHaveCount(1);
    await expect(page.locator(`#nav .nav-link[data-section="${id}"]`)).toHaveAttribute('aria-current', 'page');

    await navTransitionsSettled(page);
    const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
    if (results.violations.length) failures.push(describeViolations(id, results.violations));
  }

  expect(failures.join('\n'), `axe-core violations across ${SECTION_IDS.length} sections`).toBe('');
  expect(trouble, 'walking the whole exhibit must not log an error').toEqual([]);
});

test('the skip link is first in the focus order and lands focus on main', async ({ page }) => {
  const trouble = watchForTrouble(page);
  await page.goto('/crypto-lab-covert-channel-studio/');
  await expect(page.locator('#main #sec-overview')).toBeVisible();

  // SC 2.4.1. Two halves, because only a browser can answer either: the skip
  // link has to be the FIRST thing in the focus order (nothing in front of it
  // in document order is focusable), and activating it has to actually land
  // focus on #main — which depends on #main carrying tabindex="-1", something
  // no static check of the markup can confirm the browser honours.
  const firstFocusableClass = await page.evaluate(() => document.querySelector(
    'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
  )?.className);
  expect(firstFocusableClass).toBe('skip-link');

  await page.locator('a.skip-link').focus();
  await expect(page.locator('a.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();

  expect(trouble).toEqual([]);
});

test('opening the page draws no focus ring around the exhibit; the keyboard still gets one', async ({ page }) => {
  const main = page.locator('#main');

  // The Overview: a plain page load leaves focus where the browser put it.
  await page.goto('/crypto-lab-covert-channel-studio/');
  await expect(page.locator('#main #sec-overview')).toBeVisible();
  await expect(main).not.toBeFocused();
  await expect(main).toHaveCSS('outline-style', 'none');

  // The skip link, used from the keyboard, shows where focus went.
  await page.keyboard.press('Tab');
  await expect(page.locator('a.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(main).toBeFocused();
  await expect(main).toHaveCSS('outline-style', 'solid');

  // An exhibit's own address: focus is in the exhibit, without the ring...
  await page.goto('about:blank');
  await page.goto('/crypto-lab-covert-channel-studio/#dns');
  await expect(page.locator('#main #sec-dns')).toBeVisible();
  await expect(main).toBeFocused();
  await expect(main).toHaveCSS('outline-style', 'none');

  // ...until focus has left it once.
  await page.locator('a.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(main).toBeFocused();
  await expect(main).toHaveCSS('outline-style', 'solid');
});

test('the skip link moves focus into main WITHOUT navigating away from the section', async ({ page }) => {
  const trouble = watchForTrouble(page);

  // The third half of SC 2.4.1, and the one the test above cannot see: landing
  // focus on #main is worth nothing if the content under it has been swapped
  // out on the way. `href="#main"` makes the browser write `location.hash`,
  // which fires the `hashchange` listener in js/app.js; `#main` is not a
  // registered section, so parseHash() falls back to 'overview' and applyHash()
  // routes there. A reader three sections deep pressed "Skip to main content"
  // and was returned to the Overview — which is worse than having no skip link
  // at all, because the one above passes either way.
  //
  // Deep-linked WITH a seed on purpose: the reroute also rewrites the URL, so
  // this pins the seed surviving it as well as the section.
  await page.goto('/crypto-lab-covert-channel-studio/#dns?seed=probe-seed');
  await expect(page.locator('#main #sec-dns')).toBeVisible();
  await expect(page.locator('#header-controls #seed-input')).toHaveValue('probe-seed');

  await page.locator('a.skip-link').focus();
  await expect(page.locator('a.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');

  // 1. Focus still has to land on main. This is the part that already worked,
  //    asserted first so a regression here is never mistaken for the reroute.
  await expect(page.locator('#main')).toBeFocused();

  // Proving an ABSENCE needs a settling window: the reroute is synchronous
  // inside the hashchange handler, but asserting one frame after Enter would
  // pass against the broken code too. 500ms is four times the 120ms route
  // transition, so anything that was going to move has moved.
  await page.waitForTimeout(500);

  // 2. The URL must not have moved. Not `#overview?seed=probe-seed`, and not
  //    `#main` either — the skip link is not a route.
  expect(new URL(page.url()).hash, 'the skip link must not rewrite the route')
    .toBe('#dns?seed=probe-seed');

  // 3. The section the reader was on must still be the one rendered, and still
  //    the one the sidebar says is current.
  await expect(page.locator('#main .section')).toHaveCount(1);
  await expect(page.locator('#main #sec-dns')).toBeVisible();
  await expect(page.locator('#nav .nav-link[data-section="dns"]')).toHaveAttribute('aria-current', 'page');

  // 4. And the seed is untouched in the live control. The production build is
  // bundled, so there is deliberately no separately importable /js/state.js.
  await expect(page.locator('#header-controls #seed-input')).toHaveValue('probe-seed');

  expect(trouble, 'activating the skip link must not log an error').toEqual([]);
});

test('a shared URL restores the section, seed and view mode it encodes', async ({ page }) => {
  const trouble = watchForTrouble(page);

  // Hash routing is this lab's whole sharing mechanism, and boot() has to read
  // the hash BEFORE it builds the header, or the controls describe a different
  // simulation from the one being run. That ordering only exists at load time,
  // so this needs its own page rather than a hash change on an open one.
  await page.goto('/crypto-lab-covert-channel-studio/#warden?seed=gate-probe&mode=defender');

  await expect(page.locator('#main #sec-warden')).toBeVisible();
  await expect(page.locator('#nav .nav-link[data-section="warden"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#header-controls #seed-input')).toHaveValue('gate-probe');
  await expect(
    page.locator('#header-controls input[name="viewmode"][value="defender"]'),
  ).toBeChecked();

  // The round trip: the URL the lab rewrites must still carry the same state.
  expect(new URL(page.url()).hash).toBe('#warden?seed=gate-probe&mode=defender');

  expect(trouble).toEqual([]);
});

test('a hash change on an ALREADY-OPEN page moves the header controls too, not just the state', async ({ page }) => {
  const trouble = watchForTrouble(page);

  // The sibling test above deliberately uses a fresh `goto`, because boot()
  // reads the hash BEFORE buildHeader() and that ordering only exists at load
  // time. This is the other half, and nothing in this repository covered it:
  // changing `location.hash` on a page that is already up. That is the back
  // button, a pasted link followed while the exhibit is open, and every in-page
  // `location.hash = …`. It goes through the `hashchange` listener, which the
  // DOM shim in test/dom-shim.js stubs to a no-op, so no Node gate can fire it.
  await page.goto('/crypto-lab-covert-channel-studio/#dns');
  await expect(page.locator('#main #sec-dns')).toBeVisible();
  await expect(page.locator('#header-controls #seed-input')).toHaveValue('crypto-lab');
  await expect(page.locator('#header-controls input[name="viewmode"][value="sender"]')).toBeChecked();

  await page.evaluate(() => { window.location.hash = '#dns?seed=hashchange-probe&mode=defender'; });

  // The production build intentionally exposes no importable source modules.
  // The header and rendered view are the public observations of the live store.
  await expect(page.locator('#header-controls #seed-input')).toHaveValue('hashchange-probe');
  await expect(page.locator('#header-controls input[name="viewmode"][value="defender"]')).toBeChecked();

  // …and this is the half that was broken. buildHeader() had exactly one call
  // site, inside boot(), and `reason: 'seed'` falls through onStateChange() to
  // `current.refresh(state)`, which re-renders the section's OUTPUT panels and
  // never touches the header. So the Seed field went on showing 'crypto-lab'
  // while every simulation on the page ran on 'hashchange-probe', and the
  // Sender/Defender radios went on showing Sender in Defender mode.
  await expect(page.locator('#header-controls #seed-input')).toHaveValue('hashchange-probe');
  await expect(page.locator('#header-controls input[name="viewmode"][value="defender"]')).toBeChecked();
  await expect(page.locator('#header-controls input[name="viewmode"][value="sender"]')).not.toBeChecked();

  // The hidden-message input is the third control in the header and the third
  // casualty of that single call site. A hash never carries a message, so a
  // hashchange cannot make it stale — but it is rebuilt along with the other
  // two, so assert it still agrees with the store afterwards, byte counter
  // included, rather than being silently reset to the default.
  await expect(page.locator('#header-controls .msg-field .msg-input')).toHaveValue('HELLO');
  await expect(page.locator('#header-controls .msg-counter')).toHaveText('5/24 B');

  // The view-mode change has to have reached the section as well as the header.
  await expect(page.locator('#main #sec-dns')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#dns?seed=hashchange-probe&mode=defender');

  expect(trouble, 'a hash change must not log an error').toEqual([]);
});

/* ---- where a control's accessible name actually comes from ------------------
 *
 * axe-core's `label` rule is satisfied by a non-empty `placeholder`. That is
 * faithful to the HTML accessible name computation — the placeholder really is
 * a last-resort step for a text input — but it is not a name anything should
 * ship on: the placeholder vanishes the moment the field has content, so the
 * name disappears exactly when a user needs to check what they are editing, and
 * it is drawn at hint-text weight and colour.
 *
 * The consequence for THIS gate is sharper than a style objection. Delete the
 * `<label>` from a field that also carries a placeholder and the axe scan above
 * stays green — the control still has *a* name, so `label` does not fire.
 * Nothing in the browser gate would notice the label had gone.
 *
 * So the rule below is deliberately STRICTER than axe. It does not ask "does
 * this control have a name?" — axe already asks that, and is kept for it. It
 * asks "does the name come from a mechanism that stays exposed once the field
 * is in use?", and accepts exactly four:
 *
 *     label[for="id"]     a <label> anywhere in the document pointing at it
 *     a wrapping <label>  the control nested inside its own <label>
 *     aria-label          an explicit name on the control
 *     aria-labelledby     an explicit name by reference, with real text behind it
 *
 * A `placeholder` alone FAILS. A `title` alone FAILS. Both are hints. A control
 * with a real label AND a placeholder PASSES — a hint beside a label is fine,
 * and the glossary filter is exactly that shape, asserted by name below.
 */

/**
 * What counts as a form control here.
 *
 * Four input types are excluded, and the exclusions are about what a name could
 * even mean for them:
 *
 *   [type="hidden"] — never rendered and never in the accessibility tree, so
 *                     there is nothing to name and nothing to announce.
 *   [type="submit"] — named by its `value`, and by a user-agent default
 *                     ("Submit") when `value` is absent, so it is never nameless.
 *   [type="button"] — named by its `value`, for the same reason.
 *   [type="image"]  — named by its `alt`, which IS a real labelling mechanism,
 *                     just not one of the four this rule lists.
 *
 * None of the four accepts a `placeholder` at all, which is the blind spot this
 * rule exists to close — so including them would only add noise. `reset` is the
 * one other button-shaped type; this exhibit has none, and if one is ever added
 * it belongs on this list for the same `value` reason.
 *
 * An <input> with no `type` attribute defaults to text and IS in scope: the
 * :not() chain matches it, because an absent attribute matches no [type=...].
 */
const NAME_SCOPE_SELECTOR = [
  'input:not([type="hidden" i]):not([type="submit" i]):not([type="button" i]):not([type="image" i])',
  'select',
  'textarea',
  '[role="searchbox"]',
  '[role="combobox"]',
  '[role="textbox"]',
].join(', ');

/**
 * Runs IN THE PAGE. Reports, per control, every real labelling mechanism that
 * produced text for it — and, separately, the placeholder and title it has, so
 * a failure can say what the control was relying on instead.
 *
 * Self-contained on purpose: Playwright serialises this function into the page,
 * so it can close over nothing from this module.
 *
 * @param {{selector: string, rootSelector?: string}} opts
 */
function auditNameSources({ selector, rootSelector }) {
  const root = rootSelector ? document.querySelector(rootSelector) : document;
  if (!root) throw new Error(`audit root ${rootSelector} was not found in the page`);

  /**
   * The text a labelling element actually contributes to an accessible name.
   * `aria-hidden="true"` and `hidden` subtrees contribute nothing — the switch
   * and segmented controls wrap a decorative track and an icon inside their own
   * <label>, and counting those as the label text would let a label made only
   * of decoration pass. `skip` drops the control itself out of its wrapping
   * label, so a <select>'s option text can never masquerade as its label.
   */
  const nameText = (node, skip) => {
    if (!node) return '';
    let out = '';
    const visit = (n) => {
      if (n === skip) return;
      if (n.nodeType === Node.TEXT_NODE) { out += n.nodeValue; return; }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      if (n.getAttribute('aria-hidden') === 'true' || n.hasAttribute('hidden')) return;
      for (const child of n.childNodes) visit(child);
    };
    for (const child of node.childNodes) visit(child);
    return out.replace(/\s+/g, ' ').trim();
  };

  /** Enough to find the control again by hand. */
  const describe = (elm) => {
    const home = elm.closest('.section, header, nav, footer');
    const where = home ? (home.id || home.tagName.toLowerCase()) : 'document';
    const type = elm.getAttribute('type');
    const role = elm.getAttribute('role');
    const classes = String(elm.className || '').trim().split(/\s+/).filter(Boolean)
      .map((c) => `.${c}`).join('');
    return `${where} > ${elm.tagName.toLowerCase()}`
      + (type ? `[type="${type}"]` : '')
      + (role ? `[role="${role}"]` : '')
      + (elm.id ? `#${elm.id}` : '')
      + classes;
  };

  return [...root.querySelectorAll(selector)].map((elm) => {
    const sources = [];

    const id = elm.getAttribute('id');
    if (id) {
      // Document-wide, not within `root`: a label[for] does not have to be a
      // sibling, or even nearby.
      const texts = [...document.querySelectorAll(`label[for="${CSS.escape(id)}"]`)]
        .map((l) => nameText(l, elm)).filter(Boolean);
      if (texts.length) sources.push(`label[for="${id}"] -> "${texts[0]}"`);
    }

    const wrapping = elm.closest('label');
    if (wrapping) {
      const text = nameText(wrapping, elm);
      if (text) sources.push(`wrapping <label> -> "${text}"`);
    }

    const ariaLabel = String(elm.getAttribute('aria-label') || '').trim();
    if (ariaLabel) sources.push(`aria-label -> "${ariaLabel}"`);

    const labelledby = String(elm.getAttribute('aria-labelledby') || '').trim();
    if (labelledby) {
      const text = labelledby.split(/\s+/).filter(Boolean)
        .map((ref) => document.getElementById(ref))
        .filter(Boolean)
        .map((target) => nameText(target) || String(target.getAttribute('aria-label') || '').trim())
        .filter(Boolean)
        .join(' ');
      if (text) sources.push(`aria-labelledby="${labelledby}" -> "${text}"`);
    }

    return {
      where: describe(elm),
      sources,
      placeholder: String(elm.getAttribute('placeholder') || '').trim(),
      title: String(elm.getAttribute('title') || '').trim(),
    };
  });
}

/** Both halves of the Sender/Defender switch: eleven channel views rebuild on it. */
const VIEW_MODES = ['sender', 'defender'];

test('every form control is named by a label, aria-label or aria-labelledby — never by a placeholder', async ({ page }) => {
  const trouble = watchForTrouble(page);
  await page.goto('/crypto-lab-covert-channel-studio/');
  await expect(page.locator('#main #sec-overview')).toBeVisible();

  const failures = new Set();
  const distinct = new Set();
  let sightings = 0;
  let withPlaceholder = 0;
  let labelledAndPlaceholdered = 0;

  for (const mode of VIEW_MODES) {
    // Clicked, not poked into the store: the switch rebuilds eleven of the
    // channel views, so a control that exists in only one mode is on the page
    // only after this. The radio itself is 0x0 and opacity:0 (css/components.css
    // `.seg-input`), so the click goes to its `.seg-btn` label, the way a
    // visitor clicks it.
    await page.locator(`#header-controls input[name="viewmode"][value="${mode}"] + .seg-btn`).click();
    await expect(page.locator(`#header-controls input[name="viewmode"][value="${mode}"]`)).toBeChecked();

    for (const id of SECTION_IDS) {
      await page.locator(`#nav .nav-link[data-section="${id}"]`).click();
      const sectionSelector = id === 'challenge' ? '#main #challenge' : `#main #sec-${id}`;
      await expect(page.locator(sectionSelector)).toBeVisible();

      // The whole document, not just #main: the header's three global controls
      // and the sidebar are on every one of these surfaces too, and a label
      // deleted there would show on all 24.
      const records = await page.evaluate(auditNameSources, { selector: NAME_SCOPE_SELECTOR });
      expect(
        records.length,
        `${mode}/${id}: the audit found no form controls at all — NAME_SCOPE_SELECTOR has gone stale, `
        + 'or the section did not render',
      ).toBeGreaterThan(0);

      for (const record of records) {
        sightings += 1;
        distinct.add(record.where);
        if (record.placeholder) withPlaceholder += 1;
        if (record.placeholder && record.sources.length) labelledAndPlaceholdered += 1;
        if (record.sources.length) continue;

        const relying = record.placeholder
          ? `its only name would be placeholder="${record.placeholder}", which axe's \`label\` rule `
            + 'accepts as a last resort and this rule does not'
          : record.title
            ? `its only name would be title="${record.title}", which is a hint, not a label`
            : 'and it has no placeholder or title either, so it is simply nameless';
        failures.add(
          `[${mode}] ${record.where}: no accessible name from label[for], a wrapping <label>, `
          + `aria-label or aria-labelledby — ${relying}`,
        );
      }
    }
  }

  // Counts in the log, so a run that silently audited nothing cannot read as a
  // pass.
  console.log(
    `[accessible-name-source] ${sightings} control sightings over ${SECTION_IDS.length} sections x `
    + `${VIEW_MODES.length} view modes; ${distinct.size} distinct controls; ${withPlaceholder} sightings `
    + `carried a placeholder, ${labelledAndPlaceholdered} of those also had a real label; `
    + `${failures.size} named by a placeholder or a title alone.`,
  );

  // The rule itself FIRST, so that when it bites, the message that stops the
  // run is the one naming the control and what it was relying on — not one of
  // the two coverage guards below, which would stop the run earlier with a bare
  // count and send the reader looking in the wrong place.
  expect([...failures].join('\n'), 'form controls named only by a placeholder or a title').toBe('');

  // Then the guards: a walk that collapsed, or an exhibit that no longer has
  // the label-plus-placeholder case in it, would otherwise pass vacuously. The
  // floors are well under the real figures (188 controls, 2 placeholder
  // sightings) and exist to catch a collapse, not to be kept in step.
  expect(distinct.size, 'the audit must actually reach the exhibit controls').toBeGreaterThan(20);
  expect(
    labelledAndPlaceholdered,
    'at least one control must carry a real label AND a placeholder, or the pass case is untested',
  ).toBeGreaterThan(0);

  expect(trouble, 'auditing both view modes must not log an error').toEqual([]);
});

test('the name-source rule passes a label beside a placeholder and fails a placeholder or title alone', async ({ page }) => {
  await page.goto('/crypto-lab-covert-channel-studio/');
  await expect(page.locator('#main #sec-overview')).toBeVisible();

  // 1. The production case, first, because it is the one that has to keep
  //    working. The glossary filter carries BOTH aria-label and placeholder
  //    (js/views/glossaryView.js) and must pass.
  await page.locator('#nav .nav-link[data-section="glossary"]').click();
  await expect(page.locator('#main #sec-glossary')).toBeVisible();
  const [glossary] = await page.evaluate(auditNameSources, { selector: '.glossary-search' });
  expect(glossary.placeholder, 'the glossary filter is this exhibit label-plus-placeholder case')
    .toBe('Filter terms…');
  expect(glossary.sources.join(' | '), 'a real label beside a placeholder must still pass')
    .toContain('aria-label -> "Filter glossary terms"');

  // 2. The rejections. These cannot be shown on production markup without
  //    breaking it, so three throwaway probes are built in the page, audited by
  //    the same function, and removed. No inline `style` attribute is set on
  //    them: this page's CSP is `style-src 'self'`, which refuses one.
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'name-source-probe';

    const placeholderOnly = document.createElement('input');
    placeholderOnly.type = 'text';
    placeholderOnly.id = 'probe-placeholder-only';
    placeholderOnly.setAttribute('placeholder', 'Filter terms…');

    const titleOnly = document.createElement('input');
    titleOnly.type = 'text';
    titleOnly.id = 'probe-title-only';
    titleOnly.setAttribute('title', 'Filter terms');

    const labelAndPlaceholder = document.createElement('input');
    labelAndPlaceholder.type = 'text';
    labelAndPlaceholder.id = 'probe-label-and-placeholder';
    labelAndPlaceholder.setAttribute('placeholder', 'Filter terms…');
    const realLabel = document.createElement('label');
    realLabel.setAttribute('for', 'probe-label-and-placeholder');
    realLabel.textContent = 'Filter glossary terms';

    host.append(placeholderOnly, titleOnly, realLabel, labelAndPlaceholder);
    document.body.appendChild(host);
  });

  const probes = await page.evaluate(auditNameSources, {
    selector: NAME_SCOPE_SELECTOR, rootSelector: '#name-source-probe',
  });
  const byId = Object.fromEntries(probes.map((p) => [p.where.split('#')[1], p]));

  expect(Object.keys(byId).sort(), 'all three probes must be in scope').toEqual([
    'probe-label-and-placeholder', 'probe-placeholder-only', 'probe-title-only',
  ]);
  expect(byId['probe-placeholder-only'].sources, 'a placeholder alone is not a label').toEqual([]);
  expect(byId['probe-title-only'].sources, 'a title alone is not a label').toEqual([]);
  expect(byId['probe-label-and-placeholder'].sources, 'a label beside a placeholder is a label')
    .toEqual(['label[for="probe-label-and-placeholder"] -> "Filter glossary terms"']);

  // 3. And the reason this rule exists: axe, scanning the same three probes
  //    with its own `label` rule, finds nothing wrong with any of them. If this
  //    ever fails, axe has stopped accepting a placeholder-only or title-only
  //    name and the gap above may have closed upstream — re-read the rule
  //    before deleting anything.
  const axeOnProbes = await new AxeBuilder({ page })
    .include('#name-source-probe').withRules(['label']).analyze();
  expect(
    axeOnProbes.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    'axe label rule on a placeholder-only and a title-only control: the gap this rule covers',
  ).toEqual([]);
  console.log(
    `[accessible-name-source] probes: ${probes.length} audited; `
    + `axe \`label\` violations on the same three: ${axeOnProbes.violations.length}; `
    + `rule rejections: ${probes.filter((p) => !p.sources.length).length}.`,
  );

  await page.evaluate(() => document.getElementById('name-source-probe')?.remove());
});

test('the default Active Warden view labels the estimate and exposes its limits', async ({ page }) => {
  await page.goto('/crypto-lab-covert-channel-studio/');
  await page.getByRole('button', { name: /Active Warden Lab/ }).click();
  await expect(page.getByRole('heading', { name: 'The Active Warden' })).toBeVisible();
  await expect(page.getByText('An observed BER alone cannot determine channel capacity.', { exact: false }))
    .toBeVisible();
  await expect(page.getByText('idealized binary symmetric channel model')).toBeVisible();

  await navTransitionsSettled(page);
  const { violations } = await new AxeBuilder({ page }).include('#main').withTags(WCAG_AA).analyze();
  expect(violations, describeViolations('Active Warden default', violations)).toEqual([]);
});

test('Detection Console shows the unmodified Image reference in production', async ({ page }) => {
  await page.goto('/crypto-lab-covert-channel-studio/#detection');
  const panel = page.locator('#sec-detection');
  await panel.locator('label').getByText('Image', { exact: true }).click();
  await expect(panel.getByRole('heading', { name: 'Image — indicator' })).toBeVisible();
  await expect(panel.getByText('Largest block p-value ≈ 1', { exact: true })).toBeVisible();
  await expect(panel.getByText('0.442', { exact: true })).toBeVisible();
  await expect(panel.getByText(/unmodified classroom sample image/)).toBeVisible();
  await expect(panel.getByRole('meter').last()).toHaveAccessibleName(/Educational anomaly score/);
  const { violations } = await new AxeBuilder({ page }).include('#sec-detection').withTags(WCAG_AA).analyze();
  expect(violations, describeViolations('Detection Console Image reference', violations)).toEqual([]);
});

test('Detection Console announces a missing Image sample without a verdict', async ({ page }) => {
  await page.route('**/assets/sample-cover-image-*.png', (route) => route.fulfill({ status: 404 }));
  await page.goto('/crypto-lab-covert-channel-studio/#detection');
  const panel = page.locator('#sec-detection');
  await panel.locator('label').getByText('Image', { exact: true }).click();
  const message = 'Sample image could not be loaded. No image analysis is available.';
  await expect(panel.locator('.det-detail')).toContainText(message);
  await expect(panel.getByRole('status')).toHaveText(message);
  await expect(panel.locator('.det-detail').getByRole('meter')).toHaveCount(0);
});
