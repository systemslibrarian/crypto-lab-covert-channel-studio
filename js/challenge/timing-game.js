import { simulateTiming, generateNormalGaps } from '../channels/timing.js';
import { analyzeTiming } from '../detectors/timingDetector.js';
import { textToBits } from '../utils/bits.js';

export const TIMING_THRESHOLD = 34;
export const COVERT_CASES = Object.freeze(
  [0, 8, 16, 28, 45].flatMap((jitter) =>
    ['a', 'b', 'c', 'd'].map((suffix) => Object.freeze({ jitter, suffix }))),
);
export const CLEAN_CASES = Object.freeze(
  [120, 180, 240].flatMap((mean) =>
    ['a', 'b', 'c', 'd'].map((suffix) => Object.freeze({ mean, suffix }))),
);

export function buildTimingCase(bit, index) {
  if (bit !== 0 && bit !== 1) throw new TypeError('The hidden class must be 0 or 1.');
  const cases = bit === 1 ? COVERT_CASES : CLEAN_CASES;
  if (!Number.isInteger(index) || index < 0 || index >= cases.length) {
    throw new RangeError('The case index is outside the validation corpus.');
  }
  let gaps;
  let publicCase;
  if (bit === 1) {
    const { jitter, suffix } = cases[index];
    gaps = simulateTiming(textToBits('HELLO WORLD'), {
      shortMs: 100,
      longMs: 300,
      jitterMs: jitter,
      seed: `v:tm:c:${jitter}:${suffix}`,
    }).observedGaps;
    publicCase = suffix;
  } else {
    const { mean, suffix } = cases[index];
    // The Validation Lab generates 160 clean gaps, while the covert message has
    // 88. Give both worlds the same 88-gap observation window so array length
    // cannot reveal the hidden class. The threshold-34 confusion counts remain
    // TP=16, FN=4, TN=12, FP=0 on these windows.
    gaps = generateNormalGaps(160, {
      meanMs: mean,
      seed: `v:tm:n:${mean}:${suffix}`,
    }).slice(0, 88);
    publicCase = suffix;
  }
  return Object.freeze({
    trace: Object.freeze(gaps.slice()),
    unit: 'milliseconds',
    length: gaps.length,
    case_seed: publicCase,
  });
}

export function detectorGuess(view) {
  return analyzeTiming([...view.trace]).score >= TIMING_THRESHOLD ? 1 : 0;
}

const webPlatform = {
  randomUint32() {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  },
};

function readGuess(raw) {
  if (raw === 0 || raw === 1) return raw;
  throw new TypeError('adversary(oracle) must return the integer 0 or 1.');
}

export function createTimingChallenge(platform = webPlatform) {
  const bit = platform.randomUint32() & 1;
  const cases = bit === 1 ? COVERT_CASES : CLEAN_CASES;
  const index = platform.randomUint32() % cases.length;
  const view = buildTimingCase(bit, index);
  const transcript = [];
  let sampled = false;
  let closed = false;
  let failure;

  const fail = (cause) => {
    failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');
    throw failure;
  };
  const checkOpen = () => {
    if (failure) throw failure;
    if (closed) throw new Error('This game is already closed.');
  };

  return {
    oracles: Object.freeze({
      sample: async (argument) => {
        checkOpen();
        if (argument !== null) return fail(new TypeError('Call sample(None).'));
        if (sampled) return fail(new Error('This game allows one sample(None) call.'));
        sampled = true;
        transcript.push({
          method: 'sample',
          input: 'one validation-corpus timing case',
          output: 'an inter-arrival trace, its public unit, length and case seed',
        });
        return structuredClone(view);
      },
    }),
    parseResult: readGuess,
    finish: (answer) => {
      checkOpen();
      const guess = readGuess(answer);
      closed = true;
      return {
        won: guess === bit,
        title: guess === bit ? 'Correct timing class' : 'Incorrect timing class',
        detail: `Your program called the trace ${guess ? 'covert' : 'clean'}; it was ${bit ? 'covert' : 'clean'}.`,
        queries: transcript.map((entry) => ({ ...entry })),
        distinguishing: { bit, guess },
        record: { case: view.case_seed, length: view.length },
      };
    },
    dispose: () => { closed = true; },
  };
}
