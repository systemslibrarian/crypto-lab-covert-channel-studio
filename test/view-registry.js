/**
 * view-registry.js — the one list of "every section view", shared by the gates
 * that render the whole exhibit (a11y, contrast, target size).
 *
 * Not a test file: it defines no tests. Keeping the list in one place means a
 * new section is covered by every gate at once, and the assertion below means
 * forgetting to add it here is itself a test failure rather than silent gaps.
 */

/** section id → [module basename, exported factory name] */
export const VIEW_MODULES = {
  overview: ['overviewView', 'renderOverview'],
  dns: ['dnsView', 'renderDnsView'],
  timing: ['timingView', 'renderTimingView'],
  storage: ['storageView', 'renderStorageView'],
  ordering: ['orderingView', 'renderOrderingView'],
  icmp: ['icmpView', 'renderIcmpView'],
  hopping: ['hoppingView', 'renderHoppingView'],
  http: ['httpView', 'renderHttpView'],
  stego: ['stegoView', 'renderStegoView'],
  metadata: ['metadataView', 'renderMetadataView'],
  physical: ['physicalView', 'renderPhysicalView'],
  cache: ['cacheView', 'renderCacheView'],
  detection: ['detectionView', 'renderDetectionView'],
  'detection-challenge': ['challengeView', 'renderDetectionChallengeView'],
  validation: ['validationView', 'renderValidationView'],
  warden: ['wardenView', 'renderWardenView'],
  compare: ['comparisonView', 'renderComparisonView'],
  atlas: ['atlasView', 'renderAtlasView'],
  cases: ['caseStudiesView', 'renderCaseStudiesView'],
  srm: ['srmView', 'renderSrmView'],
  concepts: ['conceptsView', 'renderConceptsView'],
  defense: ['defenseView', 'renderDefenseView'],
  glossary: ['glossaryView', 'renderGlossaryView'],
  quiz: ['quizView', 'renderQuizView'],
  // The shared package publishes TypeScript source. Vite exercises this view in
  // the production browser gate; Node intentionally skips type-stripping code
  // inside node_modules.
  challenge: [null, null],
};

/**
 * Import every view factory. The DOM shim must already be installed.
 * @returns {Promise<[string, Function][]>} [section id, factory]
 */
export async function loadViews() {
  const out = [];
  for (const [id, [mod, fn]] of Object.entries(VIEW_MODULES)) {
    if (!mod || !fn) continue;
    const factory = (await import(`../js/views/${mod}.js`))[fn];
    if (typeof factory !== 'function') throw new Error(`js/views/${mod}.js does not export ${fn}`);
    out.push([id, factory]);
  }
  return out;
}

/* ---- the app chrome -------------------------------------------------------
 * The ordinary section views are only the middle of the page. The shared
 * Python Challenge is exercised against the production build in Playwright;
 * Node cannot type-strip the pinned package's TypeScript inside node_modules.
 * The header controls,
 * the exhibit strip and the footer line are built by js/views/chromeView.js and
 * mounted by js/app.js into containers index.html declares — so until this
 * existed, the two most-visited components in the exhibit were measured by no
 * gate at all. That is the systemic reason a colour-only, 1.27:1 current-page
 * indicator survived a full accessibility pass.
 *
 * The wrappers below reproduce the ancestry index.html gives each region, so
 * the gates measure the chrome on the surfaces it really sits on rather than
 * against the page background. `CHROME_INDEX_MARKERS` is what keeps that copy
 * honest: a gate asserts index.html still contains every one of them, so
 * renaming a wrapper in the HTML fails a test instead of quietly turning this
 * into a measurement of a page that no longer exists.
 * ------------------------------------------------------------------------ */

/** Substrings index.html must still contain for the skeleton below to be true. */
export const CHROME_INDEX_MARKERS = [
  '<header class="app-header cl-topbar">',
  '<a class="brand" href="https://crypto-lab.systemslibrarian.dev/">',
  '<span class="brand-mark" aria-hidden="true">CL</span>',
  '<span class="brand-text">',
  '<span class="brand-title">Crypto Lab</span>',
  '<span class="brand-sub">systemslibrarian.dev</span>',
  '<div class="header-controls" id="header-controls"></div>',
  '<div class="page-column">',
  '<div class="cl-hero">',
  '<div class="cl-hero-main">',
  '<h1 class="cl-hero-title">Covert Channel Studio</h1>',
  '<p class="cl-hero-sub">Hidden communication in protocols, timing &amp; media</p>',
  '<p class="cl-hero-desc">',
  '<aside class="cl-hero-why" aria-label="Why it matters">',
  '<span class="cl-hero-why-label">WHY IT MATTERS</span>',
  '<p class="cl-hero-why-text">',
  '<nav class="exhibit-strip" id="nav" aria-label="Exhibits"></nav>',
  '<footer class="scripture-footer">',
  '<p class="footer-links" id="footer"></p>',
];

/**
 * Build the app chrome the same way app.js does, inside index.html's wrappers.
 * The DOM shim must already be installed.
 * @returns {Promise<[string, Function][]>} [region id, factory] — same shape as
 *   loadViews(), so a gate can concatenate the two lists.
 */
export async function loadChrome() {
  const { el, div } = await import('../js/views/dom.js');
  const { headerControls, exhibitStrip, footerContent } = await import('../js/views/chromeView.js');
  const { SECTIONS, VIEW_MODES, MAX_MESSAGE_BYTES, VERSION } = await import('../js/state.js');
  const noop = () => {};

  return [
    ['chrome-header', (state) => ({
      node: el('header', { class: 'app-header cl-topbar' },
        // Static in index.html, reproduced here so its text is measured too.
        el('a', { class: 'brand', attrs: { href: 'https://crypto-lab.systemslibrarian.dev/' } },
          el('span', { class: 'brand-mark', attrs: { 'aria-hidden': 'true' }, text: 'CL' }),
          el('span', { class: 'brand-text' },
            el('span', { class: 'brand-title', text: 'Crypto Lab' }),
            el('span', { class: 'brand-sub', text: 'systemslibrarian.dev' }))),
        div({ class: 'header-controls' }, ...headerControls({
          message: state.message,
          seed: state.seed,
          viewMode: state.viewMode,
          maxBytes: MAX_MESSAGE_BYTES,
          viewModes: VIEW_MODES,
          onMessage: noop, onSeed: noop, onViewMode: noop,
        }))),
    })],
    ['chrome-hero', () => ({
      // Static in index.html: the page title and sub-line that used to stand in
      // the header, and the standard hero text beside them.
      node: div({ class: 'page-column' },
        div({ class: 'cl-hero' },
          div({ class: 'cl-hero-main' },
            el('h1', { class: 'cl-hero-title', text: 'Covert Channel Studio' }),
            el('p', { class: 'cl-hero-sub', text: 'Hidden communication in protocols, timing & media' }),
            el('p', { class: 'cl-hero-desc', text: 'What this lab shows' })),
          el('aside', { class: 'cl-hero-why', attrs: { 'aria-label': 'Why it matters' } },
            el('span', { class: 'cl-hero-why-label', text: 'WHY IT MATTERS' }),
            el('p', { class: 'cl-hero-why-text', text: 'Why it matters' })))),
    })],
    ['chrome-nav', () => {
      const node = el('nav', { class: 'exhibit-strip', attrs: { 'aria-label': 'Exhibits' } },
        ...exhibitStrip(SECTIONS, noop));
      // app.js marks the active link as the route changes; the resting styles
      // are measured on the others.
      const [first] = node.childNodes[0].childNodes[0].childNodes
        .filter((n) => (n.className || '').split(' ').includes('nav-link'));
      if (first) first.setAttribute('aria-current', 'page');
      return { node };
    }],
    ['chrome-footer', () => ({
      node: el('footer', { class: 'scripture-footer' },
        el('p', { class: 'footer-links' }, ...footerContent(VERSION)),
        // Static in index.html, reproduced here so its colour is measured too.
        el('p', { text: 'So whether you eat or drink or whatever you do, do it all for the glory of God. — 1 Corinthians 10:31' })),
    })],
  ];
}
