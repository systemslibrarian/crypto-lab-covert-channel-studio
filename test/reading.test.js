import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const reading = readFileSync(new URL('../js/reading.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const expectedDois = [
  '10.1145/2684195',
  '10.1145/1030083.1030108',
  '10.1145/3339252.3341477',
  '10.48550/arxiv.1306.2252',
];

test('Further reading pins the reviewed DOI set and the official Shannon source', () => {
  const found = [...reading.matchAll(/doi:\s*'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(found, expectedDois);
  assert.match(reading, /people\.math\.harvard\.edu\/.+shannon\/.+entropy\.pdf/);
  for (const doi of expectedDois) assert.match(readme, new RegExp(doi.replaceAll('.', '\\.')));
});

test('Further reading is mounted outside main and every named exhibit exists', () => {
  const mainEnd = index.indexOf('</main>');
  const readingAt = index.indexOf('id="lecture-reading"');
  assert.ok(readingAt > mainEnd, 'Further reading follows and is outside main');
  for (const id of ['sec-overview', 'sec-timing', 'sec-ordering', 'challenge']) {
    const sources = `${index}\n${readFileSync(new URL('../js/views/overviewView.js', import.meta.url), 'utf8')}\n${readFileSync(new URL('../js/views/timingView.js', import.meta.url), 'utf8')}\n${readFileSync(new URL('../js/views/orderingView.js', import.meta.url), 'utf8')}\n${readFileSync(new URL('../js/views/studentChallengeView.js', import.meta.url), 'utf8')}`;
    assert.match(sources, new RegExp(`id: ['"]${id}['"]|id="${id}"`), id);
  }
  const challengeWhy = reading.match(/challenge:\s*\[([\s\S]*?)\n\s*\]/)?.[1] ?? '';
  assert.doesNotMatch(challengeWhy, /\b\d+\.\d+\b/);
});
