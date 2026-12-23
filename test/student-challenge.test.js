import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  ARGUMENT_MESSAGE,
  CLEAN_CASES,
  COVERT_CASES,
  GUESS_MESSAGE,
  JITTER_SETTINGS,
  MEAN_SETTINGS,
  OBSERVED_GAPS,
  REPEAT_MESSAGE,
  buildTimingCase,
  cleanGap,
  covertGap,
  createTimingChallenge,
  detectorGuess,
  drawTimingTrace,
} from '../js/challenge/timing-game.js';
import { simulateTiming, generateNormalGaps } from '../js/channels/timing.js';
import { analyzeTiming } from '../js/detectors/timingDetector.js';
import { textToBits } from '../js/utils/bits.js';

const fixtures = JSON.parse(readFileSync(new URL('../python/fixtures/vectors.json', import.meta.url), 'utf8'));

/** A platform whose 32-bit words come from a list, then from a counter. */
function scripted(...values) {
  let counter = 7;
  const drawn = [];
  return {
    drawn,
    randomUint32() {
      const value = values.length ? values.shift() : (counter = (Math.imul(counter, 2654435761) + 12345) >>> 0);
      drawn.push(value);
      return value;
    },
  };
}

const realPlatform = { randomUint32: () => crypto.getRandomValues(new Uint32Array(1))[0] };

test('browser oracle independently reproduces every shared browser/Python fixture', () => {
  let corpus = 0;
  let gaps = 0;
  for (const fixture of fixtures) {
    if (fixture.kind === 'covert-gap') {
      assert.equal(covertGap(fixture.message_bit, fixture.jitter, fixture.seed), fixture.gap, fixture.name);
      gaps += 1;
      continue;
    }
    if (fixture.kind === 'clean-gap') {
      assert.equal(cleanGap(fixture.mean, fixture.seed), fixture.gap, fixture.name);
      gaps += 1;
      continue;
    }
    const view = buildTimingCase(fixture.bit, fixture.index);
    assert.equal(view.unit, fixture.unit, fixture.name);
    assert.equal(view.length, fixture.length, fixture.name);
    assert.equal(view.case_seed, fixture.case_seed, fixture.name);
    assert.deepEqual(view.trace.slice(0, 8), fixture.first, fixture.name);
    assert.deepEqual(view.trace.slice(-3), fixture.last, fixture.name);
    assert.equal(analyzeTiming([...view.trace]).score, fixture.score, fixture.name);
    assert.equal(detectorGuess(view), fixture.guess, fixture.name);
    corpus += 1;
  }
  assert.deepEqual({ corpus, gaps }, { corpus: 5, gaps: 9 });
});

test('equal windows remove the trivial trace-length class leak', () => {
  const lengths = new Set();
  for (const [bit, cases] of [[0, CLEAN_CASES], [1, COVERT_CASES]]) {
    for (let index = 0; index < cases.length; index += 1) lengths.add(buildTimingCase(bit, index).length);
  }
  for (const first of [0, 1]) {
    const { trace } = drawTimingTrace(scripted(first));
    lengths.add(trace.length);
  }
  assert.deepEqual([...lengths], [OBSERVED_GAPS]);
});

test('threshold 34 has exact balanced success 0.9 on the fixed validation corpus', () => {
  const covertWins = COVERT_CASES.filter((_, index) => detectorGuess(buildTimingCase(1, index)) === 1).length;
  const cleanWins = CLEAN_CASES.filter((_, index) => detectorGuess(buildTimingCase(0, index)) === 0).length;
  assert.deepEqual({ covertWins, cleanWins }, { covertWins: 16, cleanWins: 12 });
  assert.equal((covertWins / 20 + cleanWins / 12) / 2, 0.9);
});

test('a game trace is the lab’s own generator with a fresh seed for every gap', () => {
  // Covert: bit word 1, setting word 2 (jitter 16), then per gap two seed words and one message word.
  const covertPlatform = scripted(1, 2);
  const covert = drawTimingTrace(covertPlatform);
  assert.equal(covert.bit, 1);
  assert.equal(covert.setting, 16);
  assert.equal(covertPlatform.drawn.length, 2 + 3 * OBSERVED_GAPS);
  for (let index = 0; index < OBSERVED_GAPS; index += 1) {
    const [high, low, messageWord] = covertPlatform.drawn.slice(2 + 3 * index, 5 + 3 * index);
    const seed = `${high.toString(16).padStart(8, '0')}${low.toString(16).padStart(8, '0')}`;
    const gap = simulateTiming([messageWord & 1], { shortMs: 100, longMs: 300, jitterMs: 16, seed }).observedGaps[0];
    assert.equal(covert.trace[index], Math.round(gap * 10) / 10, `covert gap ${index}`);
  }
  // Clean: bit word 0, setting word 4 (mean 180), then per gap two seed words.
  const cleanPlatform = scripted(0, 4);
  const clean = drawTimingTrace(cleanPlatform);
  assert.equal(clean.bit, 0);
  assert.equal(clean.setting, 180);
  assert.equal(cleanPlatform.drawn.length, 2 + 2 * OBSERVED_GAPS);
  const seeds = new Set();
  for (let index = 0; index < OBSERVED_GAPS; index += 1) {
    const [high, low] = cleanPlatform.drawn.slice(2 + 2 * index, 4 + 2 * index);
    const seed = `${high.toString(16).padStart(8, '0')}${low.toString(16).padStart(8, '0')}`;
    seeds.add(seed);
    const gap = generateNormalGaps(1, { meanMs: 180, seed })[0];
    assert.equal(clean.trace[index], Math.round(gap * 10) / 10, `clean gap ${index}`);
  }
  assert.equal(seeds.size, OBSERVED_GAPS, 'every gap has its own seed');
});

test('every gap is rounded to 0.1 ms', () => {
  for (const first of [0, 1]) {
    const { trace } = drawTimingTrace(scripted(first, 3));
    for (const gap of trace) {
      assert.ok(gap >= 1, `${gap} is at least 1 ms`);
      assert.equal(Math.round(gap * 10) / 10, gap, `${gap} is a multiple of 0.1 ms`);
    }
    assert.ok(trace.some((gap) => !Number.isInteger(gap)) || first === 1, 'clean gaps keep their tenths');
  }
});

test('the hidden class and the setting are fair, unbiased crypto draws', () => {
  // 2^32 is not a multiple of 3 or 5: a word in the top remainder is drawn again.
  const skipped = scripted(0, 0xffffffff, 2);
  assert.equal(drawTimingTrace(skipped).setting, MEAN_SETTINGS[2]);
  const skippedCovert = scripted(1, 0xffffffff, 3);
  assert.equal(drawTimingTrace(skippedCovert).setting, JITTER_SETTINGS[3]);
  for (let setting = 0; setting < 5; setting += 1) {
    assert.equal(drawTimingTrace(scripted(1, setting)).setting, JITTER_SETTINGS[setting]);
  }
  // Real games: both classes and every setting occur, and no two traces repeat.
  const seen = new Set();
  const traces = new Set();
  for (let game = 0; game < 200; game += 1) {
    const { bit, setting, trace } = drawTimingTrace(realPlatform);
    seen.add(`${bit}:${setting}`);
    traces.add(trace.join(','));
  }
  assert.equal(seen.size, JITTER_SETTINGS.length + MEAN_SETTINGS.length);
  assert.equal(traces.size, 200);
});

test('no game trace is a trace of the fixed corpus, and covert traces carry fresh message bits', () => {
  const corpus = new Set();
  for (const [bit, cases] of [[0, CLEAN_CASES], [1, COVERT_CASES]]) {
    for (let index = 0; index < cases.length; index += 1) corpus.add(buildTimingCase(bit, index).trace[0]);
  }
  const hello = textToBits('HELLO WORLD');
  let covertGames = 0;
  let distance = 0;
  for (let game = 0; game < 200; game += 1) {
    const { bit, trace } = drawTimingTrace(realPlatform);
    assert.ok(!corpus.has(trace[0]) || trace[0] === 100 || trace[0] === 300, 'not a corpus trace');
    if (bit === 1) {
      covertGames += 1;
      distance += trace.reduce((sum, gap, index) => sum + ((gap >= 200 ? 1 : 0) !== hello[index] ? 1 : 0), 0);
    }
  }
  // Fresh bits are about 44 of 88 away from HELLO WORLD; the fixed message would be near 0.
  assert.ok(distance / covertGames > 30, `mean distance ${distance / covertGames}`);
});

test('clean gaps no longer show the generator’s 2^-32 grid', () => {
  // Without rounding, exp(-gap / mean) * 2^32 is a whole number for every clean gap,
  // which tells clean from covert with no timing statistic at all.
  let onGrid = 0;
  let total = 0;
  for (let game = 0; game < 40; game += 1) {
    const mean = MEAN_SETTINGS[game % 3];
    for (let index = 0; index < OBSERVED_GAPS; index += 1) {
      const seed = `${game}:${index}`;
      const gap = cleanGap(mean, seed);
      const scaled = Math.exp(-gap / mean) * 2 ** 32;
      if (Math.abs(scaled - Math.round(scaled)) < 1e-3) onGrid += 1;
      total += 1;
    }
  }
  assert.ok(onGrid / total < 0.01, `${onGrid} of ${total} gaps on the grid`);
});

test('the sample reveals only the trace, its unit and its length', async () => {
  for (const first of [0, 1]) {
    const game = createTimingChallenge(scripted(first));
    const view = await game.oracles.sample(null);
    assert.deepEqual(Object.keys(view).sort(), ['length', 'trace', 'unit']);
    assert.equal(view.unit, 'milliseconds');
    assert.equal(view.length, OBSERVED_GAPS);
    assert.equal(view.trace.length, OBSERVED_GAPS);
    assert.ok(view.trace.every((gap) => typeof gap === 'number' && Number.isFinite(gap)));
  }
});

test('oracle is one-shot, immutable, typed and fail-closed', async () => {
  for (const argument of [1, 0, false, [], [null, null], 'None', undefined]) {
    const malformed = createTimingChallenge(scripted(0));
    await assert.rejects(malformed.oracles.sample(argument), new RegExp(ARGUMENT_MESSAGE.replace(/[().]/g, '\\$&')));
    // The first broken rule ends the game: a correct call and an answer are refused too.
    await assert.rejects(malformed.oracles.sample(null), /Call oracle\.sample\(None\)/);
    assert.throws(() => malformed.finish(0), /Call oracle\.sample\(None\)/);
  }

  const game = createTimingChallenge(scripted(1));
  const view = await game.oracles.sample(null);
  view.trace[0] = -1;
  await assert.rejects(game.oracles.sample(null), /one oracle\.sample\(None\) call/);
  await assert.rejects(game.oracles.sample(null), /one oracle\.sample\(None\) call/);
  assert.throws(() => game.finish(1), /one oracle\.sample\(None\) call/);
  assert.equal(REPEAT_MESSAGE, 'This game allows one oracle.sample(None) call.');

  const parser = createTimingChallenge(scripted(0));
  for (const raw of [true, false, '1', 2, -1, 0.5, null, undefined, [1]]) {
    assert.throws(() => parser.parseResult(raw), (error) => error.message === GUESS_MESSAGE, String(raw));
  }
  assert.equal(parser.parseResult(0), 0);
  assert.equal(parser.parseResult(1), 1);

  const closed = createTimingChallenge(scripted(0));
  assert.equal((await closed.finish(0)).won, true);
  await assert.rejects(closed.oracles.sample(null), /already closed/);
  assert.throws(() => closed.finish(0), /already closed/);

  const unsampled = createTimingChallenge(scripted(1));
  assert.equal((await unsampled.finish(1)).won, true, 'sampling is allowed, not required');
});

test('checker and rendered title agree for correct and incorrect answers', async () => {
  for (const bit of [0, 1]) {
    const correct = createTimingChallenge(scripted(bit));
    const accepted = await correct.finish(bit);
    assert.equal(accepted.won, true);
    assert.equal(accepted.title, 'Correct timing class');
    assert.deepEqual(accepted.distinguishing, { bit, guess: bit });

    const wrong = createTimingChallenge(scripted(bit));
    const rejected = await wrong.finish(1 - bit);
    assert.equal(rejected.won, false);
    assert.equal(rejected.title, 'Incorrect timing class');
    assert.deepEqual(rejected.distinguishing, { bit, guess: 1 - bit });
  }
});

test('the result text and the record name the class and setting only after the answer', async () => {
  const covert = createTimingChallenge(scripted(1, 4));
  await covert.oracles.sample(null);
  const covertOutcome = await covert.finish(0);
  assert.equal(covertOutcome.detail, 'Your program called the trace clean. It was covert, jitter 45 ms.');
  assert.deepEqual(covertOutcome.record, { class: 'covert', setting_ms: 45, length: OBSERVED_GAPS });
  assert.deepEqual(covertOutcome.queries, [{
    method: 'sample', input: 'None', output: `one trace of ${OBSERVED_GAPS} gaps in milliseconds`,
  }]);

  const clean = createTimingChallenge(scripted(0, 0));
  const cleanOutcome = await clean.finish(1);
  assert.equal(cleanOutcome.detail, 'Your program called the trace covert. It was clean, mean gap 120 ms.');
  assert.deepEqual(cleanOutcome.record, { class: 'clean', setting_ms: 120, length: OBSERVED_GAPS });
  assert.deepEqual(cleanOutcome.queries, []);
});

test('the lab’s detector wins about 0.89 of fresh games and a constant answer about 0.5', async () => {
  // 400 games. Detector: p = 0.888 (simulated with 20,000 traces per setting), so
  // 5 standard deviations is ±0.079. Constant answer: p = 0.5, ±0.125.
  let detector = 0;
  let constant = 0;
  for (let game = 0; game < 400; game += 1) {
    const challenge = createTimingChallenge(realPlatform);
    const view = await challenge.oracles.sample(null);
    detector += (await challenge.finish(detectorGuess(view))).won ? 1 : 0;
    constant += (await createTimingChallenge(realPlatform).finish(0)).won ? 1 : 0;
  }
  assert.ok(detector / 400 > 0.80 && detector / 400 < 0.97, `detector ${detector}/400`);
  assert.ok(constant / 400 > 0.375 && constant / 400 < 0.625, `constant ${constant}/400`);
});
