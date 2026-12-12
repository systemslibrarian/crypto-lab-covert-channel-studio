# Contributing to Covert Channel Studio

Thanks for your interest. This is an **educational, defensive** security lab, and contributions
are welcome — but the project has hard boundaries that keep it a teaching tool rather than a
tool. Please read this before opening a pull request.

## The non-negotiable safety boundary

This project is a **100% client-side simulation**. Every packet, DNS query, resolver, timing
event, and image is a plain JavaScript object rendered in the browser. Contributions that would
make it deployable are **out of scope and will be rejected**, including:

- raw sockets, packet crafting/injection, or any real network transmission;
- live DNS/ICMP tunneling, exfiltration, command-and-control, or remote destinations;
- anything framed as "how to attack," a "stealth optimizer," or ranking channels by evasiveness;
- claims that any channel is "undetectable," "invisible," or "untraceable."

New carriers are welcome **as deterministic in-memory models** with honest fidelity notes. The
project's positioning is *theory → simulation → measurement → detection → mitigation → evidence*,
not "the most channels."

## Development

The application remains vanilla ES modules, but Vite builds the production Pages bundle and self-hosted Python runtime.

```bash
git clone https://github.com/systemslibrarian/crypto-lab-covert-channel-studio.git
cd crypto-lab-covert-channel-studio
npm install
npm run serve
npm test
npm run test:python
npm run build
npm run test:a11y
```

`file://` will not work (ES modules need http(s)).

## What CI enforces

Every push runs the Node suite, Python kit, production build and browser gate. Your change should keep all of them green. The suite includes:

- **Logic + known-answer tests** for the utilities, channels, detectors, and the published
  statistical methods (`test/methods.test.js`, `test/validation.test.js`). If you add or change a
  detector, add a known-answer or validation test for it.
- **An accessibility gate** (`test/a11y.test.js`) that renders every view in both view modes and
  fails if any control lacks an accessible name or any scrollable region is not a focusable,
  labelled region. New views must pass it.

## Code conventions

- **Keep dependencies pinned and minimal.** The shared Challenge package uses an immutable Git SHA and packages its exact Python runtime through Vite.
- **Keep simulation logic DOM-free.** `js/channels`, `js/detectors`, `js/analysis`, and `js/utils`
  must run under Node with no DOM so they stay unit-testable; only `js/views` touches the DOM.
- **Determinism.** All randomness goes through the seeded PRNG (`js/utils/seededRandom.js`). Do
  not use `Date.now()` or `Math.random()` in simulation or detector code.
- **Security hygiene.** No `innerHTML` with dynamic data (build DOM with `views/dom.js`), no
  inline event handlers or external runtime origins. Dynamic Python execution stays in the
  shared opaque-origin worker and its CSP tests must keep passing.
- **Honesty over polish.** Detectors are *educational indicators, not verdicts*. Every detector
  observation states what was observed, why it may matter, and what else could cause it. Do not
  tune a detector to look good on the Validation Lab benchmark; report the honest result.

## Reporting issues

Functional or content bugs: open a GitHub issue. Security-sensitive reports: use the repository's
**Security → Report a vulnerability** (private advisories). See [SECURITY.md](SECURITY.md).
