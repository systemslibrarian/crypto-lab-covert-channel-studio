import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const list = JSON.parse(read('src/reading.json'));
const related = JSON.parse(read('src/related.json'));
const verification = JSON.parse(read('docs/doi-verification.json'));
const cardSource = read('js/reading.js');
const index = read('index.html');
const readme = read('README.md');
const expectedDois = [
  '10.1145/362375.362389',
  '10.1145/2684195',
  '10.1145/1030083.1030108',
  '10.1145/1315245.1315284',
  '10.1145/3339252.3341477',
  '10.1007/10719724_5',
  '10.48550/arxiv.1306.2252',
];
const SHANNON = 'https://people.math.harvard.edu/~ctm/home/text/others/shannon/entropy/entropy.pdf';
const section = index.slice(
  index.indexOf('<!-- BEGIN GENERATED FURTHER READING -->'),
  index.indexOf('<!-- END GENERATED FURTHER READING -->'),
);

test('Further reading pins the reviewed DOI set and the official Shannon source', () => {
  const found = list.filter((entry) => entry.doi).map((entry) => entry.doi);
  assert.deepEqual(found, expectedDois);
  assert.deepEqual(list.filter((entry) => !entry.doi).map((entry) => entry.officialSource), [SHANNON]);
  // The generated section shows exactly these sources, in the list's order.
  const links = [...section.matchAll(/<a href="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(links, list.map((entry) => (entry.doi ? `https://doi.org/${entry.doi}` : entry.officialSource)));
  for (const doi of expectedDois) assert.match(readme, new RegExp(doi.replaceAll('.', '\\.')));
  assert.ok(readme.includes(SHANNON));
});

test('every entry keeps its catalog id, check date and verification record', () => {
  assert.deepEqual(list.map((entry) => entry.catalogId),
    // Lampson 1973 is not in the Master Catalog, so its entry has no catalog id.
    [undefined, 'ARX-1406.2901v2', 'CL11033', 'CL11029', 'CL18624', 'ARX-2103.00499v1', 'CL18608', 'ARX-1306.2252v1']);
  assert.deepEqual(list.map((entry) => entry.checkedUtc),
    ['2026-12-24', '2026-12-12', '2026-12-12', '2026-12-24', '2026-12-12', '2026-12-12', '2026-12-24', '2026-12-12']);
  assert.deepEqual(verification.records.map((record) => record.doi), expectedDois);
  for (const record of verification.records) {
    assert.equal(record.citation, list.find((entry) => entry.doi === record.doi).citation);
  }
});

test('Further reading is mounted outside main and every named exhibit exists', () => {
  const mainEnd = index.indexOf('</main>');
  const readingAt = index.indexOf('id="further-reading"');
  assert.ok(mainEnd > 0 && readingAt > mainEnd, 'Further reading follows and is outside main');
  for (const id of ['sec-overview', 'sec-timing', 'sec-ordering', 'sec-stego', 'challenge']) {
    const sources = `${index}\n${read('js/views/overviewView.js')}\n${read('js/views/timingView.js')}\n${read('js/views/orderingView.js')}\n${read('js/views/stegoView.js')}\n${read('js/views/studentChallengeView.js')}`;
    assert.match(sources, new RegExp(`id: ['"]${id}['"]|id="${id}"`), id);
  }
  // Notes name exhibits by the titles the strip shows, never by an id.
  const state = read('js/state.js');
  for (const entry of list) {
    for (const name of entry.label.split(', ')) {
      assert.ok(state.includes(`label: '${name}'`), `${name} is an exhibit title`);
      assert.ok(entry.note.includes(`${name}: `), `the note of ${entry.citation} speaks for ${name}`);
    }
  }
});

test('the Challenge card and the list carry the same Challenge sentence', () => {
  const challengeWhy = cardSource.match(/challenge:\s*\[([\s\S]*?)\n\s*\]/)?.[1] ?? '';
  assert.doesNotMatch(challengeWhy, /\b\d+\.\d+\b/);
  const why = challengeWhy.match(/why: '([^']+)'/)?.[1];
  assert.ok(why, 'the card has its reading sentence');
  const cabuk = list.find((entry) => entry.doi === '10.1145/1030083.1030108');
  assert.ok(cabuk.note.endsWith(`Challenge: ${why}`));
});

test('the page follows the shared layout order, with the verse last', () => {
  const parts = [
    '<header class="app-header cl-topbar">', '<div class="page-column">', '<div class="cl-hero">',
    '<aside class="challenge-callout"', '<nav class="exhibit-strip"', '<main class="app-main"', '</main>',
    '<section id="further-reading"', '<nav class="related-demos"', '<footer class="scripture-footer">',
    'do it all for the glory of God. — 1 Corinthians 10:31</p>',
  ];
  const at = parts.map((part) => index.indexOf(part));
  for (const [i, position] of at.entries()) {
    assert.ok(position > 0, `index.html contains ${parts[i]}`);
    if (i) assert.ok(position > at[i - 1], `${parts[i]} comes after ${parts[i - 1]}`);
  }
  assert.equal(index.match(/<h1[ >]/g).length, 1, 'one page title');
  // Nothing readable follows the verse.
  const rest = index.slice(at.at(-1) + parts.at(-1).length).replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, '');
  assert.equal(rest.trim(), '');
  const relatedLinks = [...index.slice(at[8], at[9]).matchAll(/<a href="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(relatedLinks, related.map(({ id }) => `https://systemslibrarian.github.io/crypto-lab-${id}/`));
});
