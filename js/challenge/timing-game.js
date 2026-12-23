import { simulateTiming, generateNormalGaps } from '../channels/timing.js';
import { analyzeTiming } from '../detectors/timingDetector.js';
import { textToBits } from '../utils/bits.js';

export const TIMING_THRESHOLD = 34;

/** Every game shows this many gaps, in both worlds. */
export const OBSERVED_GAPS = 88;
/** Every gap the student sees is rounded to 0.1 ms, like a capture clock. */
export const RESOLUTION_MS = 0.1;
/** The covert sender's two gap lengths and its five jitter settings (ms). */
export const SHORT_MS = 100;
export const LONG_MS = 300;
export const JITTER_SETTINGS = Object.freeze([0, 8, 16, 28, 45]);
/** The three mean gaps of ordinary bursty traffic (ms). */
export const MEAN_SETTINGS = Object.freeze([120, 180, 240]);

/**
 * The Validation Lab's fixed 32-case timing corpus (seeds `v:tm:...`). The
 * game does NOT draw from it: 32 fixed traces can be memorised. It stays here
 * because the shared fixture checks that the Python kit rebuilds the lab's
 * generator exactly, and because the corpus confusion counts are documented.
 */
export const COVERT_CASES = Object.freeze(
  JITTER_SETTINGS.flatMap((jitter) =>
    ['a', 'b', 'c', 'd'].map((suffix) => Object.freeze({ jitter, suffix }))),
);
export const CLEAN_CASES = Object.freeze(
  MEAN_SETTINGS.flatMap((mean) =>
    ['a', 'b', 'c', 'd'].map((suffix) => Object.freeze({ mean, suffix }))),
);

export function buildTimingCase(bit, index) {
  if (bit !== 0 && bit !== 1) throw new TypeError('The hidden class must be 0 or 1.');
  const cases = bit === 1 ? COVERT_CASES : CLEAN_CASES;
  if (!Number.isInteger(index) || index < 0 || index >= cases.length) {
    throw new RangeError('The case index is outside the validation corpus.');
  }
  let gaps;
  if (bit === 1) {
    const { jitter, suffix } = cases[index];
    gaps = simulateTiming(textToBits('HELLO WORLD'), {
      shortMs: SHORT_MS,
      longMs: LONG_MS,
      jitterMs: jitter,
      seed: `v:tm:c:${jitter}:${suffix}`,
    }).observedGaps;
  } else {
    const { mean, suffix } = cases[index];
    // The Validation Lab generates 160 clean gaps, while the covert message has
    // 88. The first 88 keep the threshold-34 confusion counts TP=16, FN=4,
    // TN=12, FP=0 on these windows.
    gaps = generateNormalGaps(160, {
      meanMs: mean,
      seed: `v:tm:n:${mean}:${suffix}`,
    }).slice(0, OBSERVED_GAPS);
  }
  return Object.freeze({
    trace: Object.freeze(gaps.slice()),
    unit: 'milliseconds',
    length: gaps.length,
    case_seed: cases[index].suffix,
  });
}

export function detectorGuess(view) {
  return analyzeTiming([...view.trace]).score >= TIMING_THRESHOLD ? 1 : 0;
}

/** Round one gap to the 0.1 ms resolution of the game. */
export function roundGap(gap) {
  return Math.round(gap * 10) / 10;
}

/**
 * One gap of the lab's covert timing encoder: the bit, the jitter and a seed
 * go into the lab's own simulateTiming, and its one observed gap comes out.
 */
export function covertGap(messageBit, jitterMs, seed) {
  const run = simulateTiming([messageBit], { shortMs: SHORT_MS, longMs: LONG_MS, jitterMs, seed });
  return roundGap(run.observedGaps[0]);
}

/** One gap of the lab's ordinary bursty traffic (generateNormalGaps). */
export function cleanGap(meanMs, seed) {
  return roundGap(generateNormalGaps(1, { meanMs, seed })[0]);
}

const webPlatform = {
  randomUint32() {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  },
};

/** An unbiased choice of 0 .. count - 1 from 32-bit random words. */
function below(platform, count) {
  const limit = 2 ** 32 - (2 ** 32 % count);
  for (;;) {
    const value = platform.randomUint32();
    if (value < limit) return value % count;
  }
}

/**
 * The lab's generator keeps only 32 bits of state. One seed for a whole trace
 * could be searched, so every gap gets its own fresh 64-bit seed text.
 */
function freshSeed(platform) {
  const high = platform.randomUint32().toString(16).padStart(8, '0');
  const low = platform.randomUint32().toString(16).padStart(8, '0');
  return `${high}${low}`;
}

/**
 * Draw one game: a fair hidden class, one setting of that class, and 88 fresh
 * gaps. A covert trace carries 88 fresh random message bits.
 */
export function drawTimingTrace(platform = webPlatform) {
  const bit = platform.randomUint32() & 1;
  const settings = bit === 1 ? JITTER_SETTINGS : MEAN_SETTINGS;
  const setting = settings[below(platform, settings.length)];
  const trace = [];
  for (let index = 0; index < OBSERVED_GAPS; index += 1) {
    const seed = freshSeed(platform);
    trace.push(bit === 1 ? covertGap(platform.randomUint32() & 1, setting, seed) : cleanGap(setting, seed));
  }
  return { bit, setting, trace };
}

export const GUESS_MESSAGE = 'adversary(oracle) must return the number 0 or 1.';
export const ARGUMENT_MESSAGE = 'Call oracle.sample(None), with None and nothing else.';
export const REPEAT_MESSAGE = 'This game allows one oracle.sample(None) call.';

function readGuess(raw) {
  if (raw === 0 || raw === 1) return raw;
  throw new TypeError(GUESS_MESSAGE);
}

export function settingText(bit, setting) {
  return bit === 1 ? `covert, jitter ${setting} ms` : `clean, mean gap ${setting} ms`;
}

export function createTimingChallenge(platform = webPlatform) {
  const { bit, setting, trace } = drawTimingTrace(platform);
  const view = Object.freeze({ trace: Object.freeze(trace), unit: 'milliseconds', length: trace.length });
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
        if (argument !== null) return fail(new TypeError(ARGUMENT_MESSAGE));
        if (sampled) return fail(new Error(REPEAT_MESSAGE));
        sampled = true;
        transcript.push({
          method: 'sample',
          input: 'None',
          output: `one trace of ${view.length} gaps in milliseconds`,
        });
        return structuredClone(view);
      },
    }),
    parseResult: readGuess,
    finish: (answer) => {
      checkOpen();
      const guess = readGuess(answer);
      closed = true;
      const won = guess === bit;
      return {
        won,
        title: won ? 'Correct timing class' : 'Incorrect timing class',
        detail: `Your program called the trace ${guess ? 'covert' : 'clean'}. It was ${settingText(bit, setting)}.`,
        queries: transcript.map((entry) => ({ ...entry })),
        distinguishing: { bit, guess },
        record: { class: bit ? 'covert' : 'clean', setting_ms: setting, length: view.length },
      };
    },
    dispose: () => { closed = true; },
  };
}
