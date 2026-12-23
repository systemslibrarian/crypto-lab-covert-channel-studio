import { mountStudentWorkspace } from 'crypto-lab-hidden-bit/experiments';
import { createTimingChallenge } from './challenge/timing-game.js';
import { withReading } from './reading.js';

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    view = oracle.sample(None)  # one call per game
    trace = view["trace"]  # 88 gaps between packets, in milliseconds (steps of 0.1 ms)
    # print(trace[:10])  # look at a few gaps first
    # TODO: return 1 if the gaps look like the covert sender, 0 if they look like ordinary traffic.
    return 0
`;

export const PYTHON_SOLUTION = `# The lab's own timing detector, written in Python. It gives a trace a score
# from 0 to 100 from three signs of a timing channel, and says "covert" at 34 or more.
from collections import Counter
from math import log2, sqrt

def _mean(values):
    return sum(values) / len(values) if values else 0.0

def _stdev(values):
    if not values:
        return 0.0
    avg = _mean(values)
    return sqrt(sum((value - avg) ** 2 for value in values) / len(values))

# Sign 1: the gaps fall into two tight groups (short and long).
# Two-means clustering finds the two group centres; bimodality is high when the
# gaps sit close to their centre compared with the distance between the centres.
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

# Sign 2: the pattern of gaps is easy to predict.
# Each gap becomes one of 5 symbols (by rank). Corrected conditional entropy (CCE)
# measures how much a new symbol still surprises you after the ones before it.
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

# Sign 3: the spread of the gaps stays the same from window to window
# (Cabuk regularity). Ordinary bursty traffic changes its spread much more.
def _regularity(values, window=10):
    sigmas = [_stdev(values[i:i + window]) for i in range(0, len(values) - window + 1, window)]
    diffs = [abs(sigmas[i] - sigmas[j]) / sigmas[i]
             for i in range(len(sigmas)) for j in range(i + 1, len(sigmas)) if sigmas[i] > 0]
    return _stdev(diffs) if diffs else 0.0

# Each sign becomes a number from 0 to 1, and the score is their weighted mean.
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
  description: 'Look at one trace of 88 gaps between packets and decide: covert (1) or clean (0).',
  inputHint:
    'Every game makes a new trace. The lab first picks covert or clean with a fair coin, then one setting of that kind at random: one of five jitter settings for covert, one of three mean gaps for clean. Both kinds have exactly 88 gaps, so the length tells you nothing.',
  apiHint:
    'async function attack(oracle) returns 1 (covert) or 0 (clean). await oracle.sample(null) may be called once and returns trace (88 gaps in milliseconds), unit and length.',
  metric: {
    kind: 'distinguishing',
    explanation:
      'Success rate is the share of games in which your program named the right kind of trace. Signed advantage is 2 × success rate − 1: 0 means no better than guessing, 1 means always right.',
  },
  card: withReading('challenge', {
    construction: 'The lab’s two-level timing sender against ordinary bursty traffic',
    game: 'Your program gets one new trace of 88 gaps. Return 1 for covert or 0 for clean.',
    budget: 'One oracle.sample(None) call per game. A second call, any other argument, a return value other than 0 or 1, an error, or more than 4 seconds ends the run.',
    predict: 'Which jitter setting will be hardest to catch, and why? What success rate do you expect for the lab’s own detector, and for a program that always returns 0?',
  }),
  starter: 'async function attack(oracle) {\n  const view = await oracle.sample(null);\n  void view;\n  return 0;\n}',
  python: {
    starter: PYTHON_STARTER,
    apiHint:
      'def adversary(oracle) -> int: return 1 (covert) or 0 (clean). oracle.sample(None) may be called once per game. It returns a dict: trace (a list of 88 gaps in milliseconds), unit and length.',
  },
  worked: {
    source: 'async function attack(oracle) {\n  const view = await oracle.sample(null);\n  void view;\n  return 0;\n}',
    pythonSource: PYTHON_SOLUTION,
    title: 'The lab’s timing detector with its threshold of 34',
    prediction: 'A success rate of about 0.89 (signed advantage about 0.78). A program that always returns 0 has a success rate of 0.5.',
    explanation:
      'The detector catches every covert trace without jitter, about 99 in 100 at 8 ms, 91 in 100 at 16 ms and 83 in 100 at 28 ms, but only about 16 in 100 at 45 ms: there the two groups of gaps run into each other. It almost never calls a clean trace covert. So its success rate is about one half of 0.78 (covert traces) plus one half of 1.0 (clean traces). These rates come from 20,000 simulated traces for each setting. Clean traffic has many very short gaps and a few very long ones, while covert gaps stay near 100 and 300 ms. A test that compares the gaps with both kinds of traffic can do much better at 45 ms.',
  },
  createGame: () => createTimingChallenge(),
};

export function mountTimingChallenge(panel) {
  return mountStudentWorkspace(panel, {
    exercises: [timingExercise],
    kind: 'Distinguish',
    level: 'Advanced',
    goal: 'Write a Python detector that tells the lab’s covert timing traces apart from ordinary traffic.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro:
      'You are the defender. Each game shows your program the gaps between 88 packets. The covert sender hides bits in these gaps: a short gap (about 100 ms) means 0 and a long gap (about 300 ms) means 1. Ordinary traffic has gaps of many different lengths. Your program must say which one it sees.',
    rules:
      'In every game the lab flips a fair coin. On 0 it makes a clean trace; on 1 it makes a covert trace that carries new random message bits. Every gap is new and random, rounded to 0.1 ms. Call oracle.sample(None) once, then return 1 for covert or 0 for clean. A program that always gives the same answer is right half of the time.',
    worlds: [
      { label: 'b = 0', title: 'Clean timing trace', description: 'Ordinary bursty traffic: every gap is random, with a mean of 120, 180 or 240 ms.' },
      { label: 'b = 1', title: 'Covert timing trace', description: 'The covert sender: every gap is 100 or 300 ms plus random jitter with a standard deviation of 0, 8, 16, 28 or 45 ms.' },
    ],
    runtimeHint:
      'Python runs in a separate worker. A game that takes more than 4 seconds is stopped; the next Run starts a new worker and fresh games.',
    traceHint:
      'The record shows that your program asked for one trace. The hidden class appears only after your program has answered.',
    languages: ['python'],
    defaultTrials: 100,
    maxTrials: 500,
    pythonKit: { href: 'covert-channel-studio-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'covert-timing-detector-experiment.json',
  });
}
