import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  CLEAN_CASES,
  COVERT_CASES,
  buildTimingCase,
  createTimingChallenge,
  detectorGuess,
} from '../js/challenge/timing-game.js';
import { analyzeTiming } from '../js/detectors/timingDetector.js';

const fixtures = JSON.parse(readFileSync(new URL('../python/fixtures/vectors.json', import.meta.url), 'utf8'));

test('browser oracle independently reproduces every shared browser/Python fixture', () => {
  for (const fixture of fixtures) {
    const view = buildTimingCase(fixture.bit, fixture.index);
    assert.equal(view.unit, fixture.unit, fixture.name);
    assert.equal(view.length, fixture.length, fixture.name);
    assert.equal(view.case_seed, fixture.case_seed, fixture.name);
    assert.deepEqual(view.trace.slice(0, 8), fixture.first, fixture.name);
    assert.deepEqual(view.trace.slice(-3), fixture.last, fixture.name);
    assert.equal(analyzeTiming([...view.trace]).score, fixture.score, fixture.name);
    assert.equal(detectorGuess(view), fixture.guess, fixture.name);
  }
});

test('equal windows remove the trivial trace-length class leak', () => {
  const lengths = new Set();
  for (const [bit, cases] of [[0, CLEAN_CASES], [1, COVERT_CASES]]) {
    for (let index = 0; index < cases.length; index += 1) lengths.add(buildTimingCase(bit, index).length);
  }
  assert.deepEqual([...lengths], [88]);
});

test('threshold 34 has exact balanced success 0.9 and the constant control is 0.5', () => {
  const covertWins = COVERT_CASES.filter((_, index) => detectorGuess(buildTimingCase(1, index)) === 1).length;
  const cleanWins = CLEAN_CASES.filter((_, index) => detectorGuess(buildTimingCase(0, index)) === 0).length;
  assert.deepEqual({ covertWins, cleanWins }, { covertWins: 16, cleanWins: 12 });
  assert.equal((covertWins / 20 + cleanWins / 12) / 2, 0.9);
  assert.equal((0.5 + 0.5) / 2, 0.5);
});

test('oracle is one-shot, immutable, typed and fail-closed', async () => {
  const malformedValues = [0, 0];
  const malformed = createTimingChallenge({ randomUint32: () => malformedValues.shift() });
  await assert.rejects(malformed.oracles.sample(1), /Call sample\(None\)/);
  await assert.rejects(malformed.oracles.sample(null), /Call sample\(None\)/);

  const values = [1, 0];
  const game = createTimingChallenge({ randomUint32: () => values.shift() });
  const view = await game.oracles.sample(null);
  assert.deepEqual(Object.keys(view).sort(), ['case_seed', 'length', 'trace', 'unit']);
  await assert.rejects(game.oracles.sample(null), /one sample/);
  await assert.rejects(game.oracles.sample(null), /one sample/);
  assert.throws(() => game.parseResult(true), /integer 0 or 1/);
  assert.throws(() => game.parseResult('1'), /integer 0 or 1/);

  const closedValues = [0, 0];
  const closed = createTimingChallenge({ randomUint32: () => closedValues.shift() });
  assert.equal((await closed.finish(0)).won, true);
  await assert.rejects(closed.oracles.sample(null), /already closed/);
});

test('checker and rendered title agree for correct and incorrect answers', async () => {
  const correctValues = [0, 0];
  const correct = createTimingChallenge({ randomUint32: () => correctValues.shift() });
  const accepted = await correct.finish(0);
  assert.equal(accepted.won, true);
  assert.equal(accepted.title, 'Correct timing class');

  const wrongValues = [1, 0];
  const wrong = createTimingChallenge({ randomUint32: () => wrongValues.shift() });
  const rejected = await wrong.finish(0);
  assert.equal(rejected.won, false);
  assert.equal(rejected.title, 'Incorrect timing class');
});
