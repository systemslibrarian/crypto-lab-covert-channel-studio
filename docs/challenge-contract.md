# Python Challenge contract — timing-trace distinction

## Objective and result

`def adversary(oracle) -> int:` returns `1` for a covert trace or `0` for a clean trace. A game is won when the returned bit equals the hidden class bit. The page's Python runner turns `True` and `False` into `1` and `0`; any other value ends the game with an error. The metric is the success rate p; the signed distinguishing advantage is `2p - 1`, and the page reports a Wilson 95% interval on the same scale.

## Oracle

`oracle.sample(None)` may be called once per game. It returns a new mapping with:

- `trace`: 88 gaps in milliseconds, each rounded to 0.1 ms and at least 1 ms;
- `unit`: the string `milliseconds`;
- `length`: the integer `88`.

Any argument other than `None` (no argument, two arguments, `0`, `False`, a list), a second call, a call after the answer, an error, a timeout or a malformed result ends the game with an error, also when the program catches the error. The hidden class, the setting and the seeds never reach the program before scoring. After scoring, the result names the class and the setting, for example "covert, jitter 45 ms".

## Sampling

Every game draws, with `crypto.getRandomValues` on the page and `secrets` in the kit:

1. a fair class bit;
2. one setting of that class, chosen without bias: jitter 0, 8, 16, 28 or 45 ms (covert) or mean gap 120, 180 or 240 ms (clean);
3. for every one of the 88 gaps, a fresh 64-bit seed text, and for a covert trace a fresh message bit.

A covert gap is the one observed gap of the lab's `simulateTiming([bit], { shortMs: 100, longMs: 300, jitterMs, seed })`; a clean gap is the lab's `generateNormalGaps(1, { meanMs, seed })`. Both are rounded to 0.1 ms.

Why the game is built this way (each point removes a way to win without any timing statistic; each has a test):

- The first version drew one of the Validation Lab's 32 fixed traces and showed their seed suffix. A program that rebuilt the 32 traces, or only recognised them, won every game. Fresh traces remove that.
- The fixed corpus always sent HELLO WORLD. A program that decoded the gaps and compared them with HELLO WORLD won every game. Fresh random message bits remove that.
- The lab's generator (mulberry32) has 32 bits of state. An unrounded clean gap is `-mean * ln(k / 2^32)` for a whole number k, so `exp(-gap / mean) * 2^32` is a whole number for one of three known means; a program could test that grid. Rounding to 0.1 ms removes the grid, and a fresh seed for every gap makes a search over one 32-bit seed useless.
- Both classes show exactly 88 gaps, so the length tells nothing.

## Predictions

- The lab's detector at threshold 34 (the worked solution) has a success rate of about 0.888 (signed advantage about 0.78). This is a simulation with 20,000 fresh traces for each of the eight settings: covert caught 1.000, 0.986, 0.913, 0.826 and 0.158 for jitter 0, 8, 16, 28 and 45 ms; clean cleared 0.9996, 0.9999 and 0.9999 for means 120, 180 and 240 ms. Success is one half of the covert mean (0.777) plus one half of the clean mean (1.000).
- A constant answer (the control, and the starter) has a success rate of exactly 0.5.
- A likelihood test that compares the two traffic models wins nearly every game, so a student can beat the lab's detector.
- On the Validation Lab's fixed 32-trace corpus the same detector has TP=16, FN=4, TN=12, FP=0, a balanced success of exactly 0.9. That corpus is only used to check that the Python kit rebuilds the lab's generator exactly.

## Source scope

Cabuk, Brodley and Shields ("IP Covert Timing Channels: Design and Detection", CCS 2004) show in their abstract that the regularity of a timing channel can tell it apart from other traffic, and present two such tests with measures of their efficiency. The rates of this toy game say nothing about real networks. Catalog IDs and verified identifiers are in `src/reading.json` and the README.
