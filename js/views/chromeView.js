/**
 * views/chromeView.js — the app chrome: the header's global controls, the
 * exhibit strip, and the footer line.
 *
 * These three used to be private functions inside app.js. They are here because
 * app.js calls boot() at import time and reads `location` / `history`, so no
 * gate could import it — which meant the exhibit's two most-visited components
 * were measured by nothing at all. Contrast, target size and the a11y
 * invariants are all asserted by rendering the views under a DOM shim, and the
 * chrome was simply not in the list. That is how a colour-only, sub-3:1
 * current-page indicator survived a whole accessibility pass.
 *
 * Each builder is a pure node factory: state and callbacks in, an array of
 * detached nodes out, no globals beyond `document`. app.js mounts them into the
 * containers index.html declares; test/view-registry.js builds them inside the
 * same wrappers so the gates measure them on the surfaces they really sit on.
 */

import { el, div, span } from './dom.js';
import { messageInput, segmented } from './controls.js';

/**
 * The three global header controls: hidden message, seed, view mode.
 * @param {{message:string, seed:string, viewMode:string, maxBytes:number,
 *          viewModes:{SENDER:string, DEFENDER:string},
 *          onMessage?:Function, onSeed?:Function, onViewMode?:Function}} opts
 * @returns {Node[]}
 */
export function headerControls({
  message, seed, viewMode, maxBytes, viewModes,
  onMessage, onSeed, onViewMode,
}) {
  return [
    messageInput({
      value: message, maxBytes, label: 'Hidden message',
      onInput: (v) => onMessage && onMessage(v),
    }),
    seedField(seed, onSeed),
    div({ class: 'ctrl viewmode-field' },
      el('label', { class: 'ctrl-label-inline', text: 'View mode' }),
      segmented({
        name: 'viewmode', label: 'View mode', value: viewMode,
        options: [
          { value: viewModes.SENDER, label: 'Sender / Receiver', icon: '⇄' },
          { value: viewModes.DEFENDER, label: 'Defender', icon: '◎' },
        ],
        onChange: (v) => onViewMode && onViewMode(v),
      })),
  ];
}

function seedField(seed, onSeed) {
  const id = 'seed-input';
  return div({ class: 'ctrl seed-field' },
    el('label', { for: id, text: 'Seed' }),
    el('input', {
      type: 'text', id, class: 'mono', value: seed,
      attrs: { autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Deterministic simulation seed' },
      // Store the raw value: no trimming, no validation, so TYPING can never
      // make the field disagree with the seed in use. An empty seed is still a
      // perfectly valid deterministic key.
      //
      // That is only half of the agreement, and the other half does not live
      // here. This field is built once, from the seed as it stands at build
      // time, and the store's `reason: 'seed'` does not rebuild the header — so
      // a seed arriving from a hash change on an already-open page used to move
      // the simulation and leave the field behind. js/app.js applyHash() now
      // rebuilds the header when the URL moves the seed or the view mode, which
      // closes the other direction.
      on: { input: (e) => onSeed && onSeed(e.target.value) },
    }));
}

/**
 * The exhibit strip: every section in reading order, numbered from 01, with the
 * Challenge last. The number is aria-hidden, so each button is named by its
 * title alone. `aria-current="page"` is set by app.js as the route changes, not
 * here.
 * @param {{id:string,label:string}[]} sections
 * @param {Function} [onSelect] called with a section id
 * @returns {Node[]} the strip's one list
 */
export function exhibitStrip(sections, onSelect) {
  return [
    el('ol', { attrs: { role: 'list' } }, ...sections.map((s, i) => el('li', {},
      el('button', {
        class: 'nav-link exhibit-strip-item', type: 'button', dataset: { section: s.id },
        on: { click: () => onSelect && onSelect(s.id) },
      },
        span({ class: 'exhibit-strip-num', 'aria-hidden': 'true', text: String(i + 1).padStart(2, '0') }),
        span({ text: s.label }))))),
  ];
}

/**
 * The line above the verse in the footer: attribution plus the standing
 * "nothing is sent" note.
 * @param {string} version
 * @returns {Node[]}
 */
export function footerContent(version) {
  return [
    span({ text: 'Covert Channel Studio · an educational Crypto-Lab exhibit. ' }),
    span({ class: 'mono', text: `v${version} · MIT licensed.` }),
    span({ text: ' Everything here is simulated in your browser — no packets, DNS queries, or images are ever sent over the network.' }),
  ];
}
