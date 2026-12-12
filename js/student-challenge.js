import { mountStudentWorkspace } from 'crypto-lab-hidden-bit/experiments';
import { createTimingChallenge } from './challenge/timing-game.js';
import { withReading } from './reading.js';

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    view = oracle.sample(None)
    trace = view["trace"]
    # TODO: decide whether the trace is covert (1) or clean (0).
    _ = trace
    return 0
`;

export const PYTHON_SOLUTION = `from collections import Counter
from math import log2, sqrt

def _mean(values):
    return sum(values) / len(values) if values else 0.0

def _stdev(values):
    if not values:
        return 0.0
    avg = _mean(values)
    return sqrt(sum((value - avg) ** 2 for value in values) / len(values))

def _two_level(values):
    low, high = min(values), max(values)
    if low == high:
        return 0.0, 0.0
    c0 = low + (high - low) * 0.25
    c1 = low + (high - low) * 0.75
    for _ in range(16):
        a = [v for v in values if abs(v - c0) <= abs(v - c1)]
        b = [v for v in values if abs(v - c0) > abs(v - c1)]
        n0 = _mean(a) if a else c0
        n1 = _mean(b) if b else c1
        if n0 == c0 and n1 == c1:
            break
        c0, c1 = n0, n1
    separation = abs(c1 - c0)
    within = _mean([min(abs(v - c0), abs(v - c1)) for v in values])
    fit = sum(min(abs(v - c0), abs(v - c1)) <= max(1, separation * 0.2) for v in values) / len(values)
    bimodality = max(0.0, min(1.0, 1 - (within / separation) / 0.25)) if separation else 0.0
    return fit, bimodality

def _quantile_symbols(values, bins=5):
    symbols = [0] * len(values)
    for rank, (_, index) in enumerate(sorted((value, index) for index, value in enumerate(values))):
        symbols[index] = min(bins - 1, (bins * rank) // len(values))
    return symbols

def _pattern_entropy(symbols, size):
    windows = len(symbols) - size + 1
    counts = Counter(tuple(symbols[i:i + size]) for i in range(windows))
    entropy = -sum((count / windows) * log2(count / windows) for count in counts.values())
    unique = sum(count == 1 for count in counts.values()) / windows
    return entropy, unique

def _cce(values):
    symbols = _quantile_symbols(values)
    first, _ = _pattern_entropy(symbols, 1)
    previous = 0.0
    result = float("inf")
    for size in range(1, 6):
        entropy, unique = _pattern_entropy(symbols, size)
        result = min(result, entropy - previous + unique * first)
        previous = entropy
    return result

def _regularity(values, window=10):
    sigmas = [_stdev(values[i:i + window]) for i in range(0, len(values) - window + 1, window)]
    diffs = [abs(sigmas[i] - sigmas[j]) / sigmas[i]
             for i in range(len(sigmas)) for j in range(i + 1, len(sigmas)) if sigmas[i] > 0]
    return _stdev(diffs) if diffs else 0.0

def _score(trace):
    fit, bimodality = _two_level(trace)
    cce_value = max(0.0, min(1.0, 1 - _cce(trace) / 1.5))
    regularity = max(0.0, min(1.0, 1 - _regularity(trace) / 0.2))
    contributions = [(cce_value, 1.0), (regularity, 0.9), (bimodality, 0.7),
                     (fit if len(trace) >= 8 and bimodality > 0.3 else 0.0, 0.4)]
    return round(100 * sum(value * weight for value, weight in contributions) /
                 sum(weight for _, weight in contributions))

def adversary(oracle) -> int:
    view = oracle.sample(None)
    return 1 if _score(view["trace"]) >= 34 else 0
`;

export const timingExercise = {
  id: 'covert-timing-detector',
  label: 'Timing-trace detector',
  description: 'Classify one trace drawn from the lab’s declared 32-case timing benchmark.',
  inputHint:
    'Each trial samples a fresh fair clean/covert bit, then uniformly selects one case from that class. Both worlds expose the same 88-gap observation window; the public seed suffix reproduces the trace without naming its class.',
  apiHint:
    'async function attack(oracle) returns 0 or 1. await oracle.sample(null) may be called once and returns trace, unit, length and case_seed.',
  metric: {
    kind: 'distinguishing',
    explanation:
      'Success is the fraction of correct clean/covert classifications. Signed advantage is twice that rate minus one, with the Wilson success interval transformed to the same scale.',
  },
  card: withReading('challenge', {
    construction: 'Balanced timing classification game',
    game: 'See one inter-arrival trace and return 1 for covert or 0 for clean.',
    budget: 'One immutable sample is allowed. Malformed or repeated calls, a wrong return type, an exception or a timeout fail closed.',
    predict: 'The lab detector at threshold 34 succeeds with exact expectation 0.9 on this balanced game; a constant bit succeeds with probability 0.5.',
  }),
  starter: 'async function attack(oracle) {\n  const view = await oracle.sample(null);\n  void view;\n  return 0;\n}',
  python: {
    starter: PYTHON_STARTER,
    apiHint:
      'def adversary(oracle) -> int returns exactly 0 or 1. oracle.sample(None) may be called once and returns trace (finite millisecond numbers), unit, length and case_seed.',
  },
  worked: {
    source: 'async function attack(oracle) {\n  const view = await oracle.sample(null);\n  void view;\n  return 0;\n}',
    pythonSource: PYTHON_SOLUTION,
    title: 'Apply the lab’s declared timing detector and teaching threshold',
    prediction: 'Exact expected success 0.9 and signed advantage 0.8 on this balanced benchmark.',
    explanation:
      'At score 34 the detector catches 16 of 20 covert traces and clears all 12 clean traces. Balancing the hidden class makes its expected success one half of 0.8 plus one half of 1.0. The Validation Lab’s AUC is a separate ranking statistic.',
  },
  createGame: () => createTimingChallenge(),
};

export function mountTimingChallenge(panel) {
  mountStudentWorkspace(panel, {
    exercises: [timingExercise],
    kind: 'Distinguish',
    level: 'Advanced',
    goal: 'Write a Python detector that distinguishes the lab’s covert timing traces from its clean traces.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro:
      'Act as the defender for one timing trace at a time. Your program sees only packet inter-arrival gaps and decides whether they came from the toy covert encoder or ordinary bursty traffic. Repeated trials measure both what this detector catches and what it misses on the declared benchmark.',
    rules:
      'Every trial samples a fair clean/covert class and then one case uniformly within that class. Both worlds expose the same 88-gap window. Call sample once with None and return the integer 0 or 1. The hidden class and detector answer never cross the oracle bridge before scoring.',
    worlds: [
      { label: 'b = 0', title: 'Clean timing trace', description: 'A seeded exponential inter-arrival trace is selected.' },
      { label: 'b = 1', title: 'Covert timing trace', description: 'A seeded two-level trace with one of five jitter settings is selected.' },
    ],
    runtimeHint:
      'Python runs in a dedicated worker with an external deadline. A timeout terminates that worker; a later Run starts a clean worker and fresh games.',
    traceHint:
      'The transcript records only that one public trace was sampled. It never exports the clean/covert bit before scoring.',
    languages: ['python'],
    defaultTrials: 100,
    maxTrials: 500,
    pythonKit: { href: 'covert-channel-studio-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'covert-timing-detector-experiment.json',
  });
}
