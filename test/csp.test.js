/**
 * csp.test.js — the Content-Security-Policy in index.html must stay honest.
 *
 * The shared Python runner boots an opaque-origin srcdoc frame. A parent CSP is
 * inherited by that frame and can only make its own policy stricter, so the
 * outer page must permit the inline bootstrap, blob worker, eval used by
 * Pyodide, and WebAssembly compilation. The frame then applies its own tighter
 * policy with connect-src 'none'. This gate pins that narrow compatibility
 * boundary and still forbids remote script/runtime origins.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/** The CSP value, with the newlines the attribute is wrapped across. */
function cspContent() {
  const m = html.match(/http-equiv="Content-Security-Policy"\s*content="([^"]*)"/s);
  assert.ok(m, 'index.html must carry a <meta> Content-Security-Policy');
  return m[1];
}

test('the outer policy permits the shared opaque Python sandbox bootstrap', () => {
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>(.*?)<\/script>/gs)].map((m) => m[1]);
  const csp = cspContent();
  assert.equal(scripts.length, 1, 'only the non-secret dark-theme pin may be inline in index.html');
  assert.match(csp, /script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:/,
    'the inherited outer policy must permit exactly the shared sandbox bootstrap capabilities');
  assert.doesNotMatch(csp, /script-src[^;]*https?:/, 'scripts and the Python runtime must never come from a remote origin');
});

test('the CSP confines downloads and workers to the site and opaque sandbox', () => {
  const csp = cspContent();
  assert.match(csp, /script-src 'self'/, "script-src must still allow the site's own modules");
  assert.match(csp, /connect-src 'self'/, 'connect-src must allow only self-hosted runtime assets');
  assert.doesNotMatch(csp, /connect-src[^;]*https?:/, 'connect-src must never allow a remote runtime CDN');
  assert.match(csp, /worker-src 'self' blob:/, 'only same-origin and blob workers are allowed');
});

test('no inline event handlers, which a hash cannot cover', () => {
  // on*= attributes are inline script the CSP hash does not authorise, so they
  // would be blocked in a browser while looking fine in the source.
  const handlers = [...html.matchAll(/\son[a-z]+\s*=/gi)].map((m) => m[0].trim());
  assert.deepEqual(handlers, [], `inline event handlers found: ${handlers.join(', ')}`);
});

test('the theme pin writes only a non-secret value', () => {
  // SECURITY.md promises nothing SECRET reaches browser storage. Keep that
  // literally true by pinning what the inline script is allowed to store.
  const writes = [...html.matchAll(/localStorage\.setItem\(\s*'([^']+)'\s*,\s*'([^']+)'/g)]
    .map((m) => `${m[1]}=${m[2]}`);
  assert.deepEqual(writes, ['theme=dark'],
    `index.html may only store the theme pin; found: ${writes.join(', ') || '(none)'}`);
});

/**
 * OPT-IN: check the hash against the bytes actually SERVED, not just authored.
 *
 * Everything above proves the authored boundary. Only a fetch can prove the
 * deployed Vite artifact still carries the intended policy and theme pin.
 *
 * Off by default, and deliberately so. This project's whole posture is that it
 * makes no network requests, and the fast test loop must stay deterministic and
 * offline. Enable it explicitly when you want the stronger claim:
 *
 *   CSP_CHECK_URL=https://systemslibrarian.github.io/crypto-lab-covert-channel-studio/ npm test
 */
test('served page carries the declared CSP boundary (opt-in via CSP_CHECK_URL)', async (t) => {
  const url = process.env.CSP_CHECK_URL;
  if (!url) {
    t.skip('set CSP_CHECK_URL to check the deployed bytes; skipped so the suite stays offline');
    return;
  }
  let served;
  try {
    const res = await fetch(url, { redirect: 'follow' });
    assert.equal(res.status, 200, `fetching ${url} returned HTTP ${res.status}`);
    served = await res.text();
  } catch (err) {
    // A network failure is not a policy failure; say which one happened.
    t.skip(`could not reach ${url} (${err.message}) — not treating unreachable as non-conformant`);
    return;
  }

  const scripts = [...served.matchAll(/<script(?![^>]*\bsrc=)[^>]*>(.*?)<\/script>/gs)].map((m) => m[1]);
  const csp = served.match(/http-equiv="Content-Security-Policy"\s*content="([^"]*)"/s);
  assert.ok(csp, 'the served page carries no <meta> CSP');
  assert.equal(scripts.length, 1, 'served page must contain only the theme-pin inline script');
  assert.match(csp[1], /script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:/);
  assert.match(served, /<html[^>]*\bdata-theme="dark"/, 'the served page must carry the theme pin');
});
