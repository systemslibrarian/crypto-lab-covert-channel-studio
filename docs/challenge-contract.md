# Python Challenge contract — timing-trace distinction

This contract was derived from the five reviewed primary sources and the lab’s existing deterministic timing-validation corpus before implementation. The implementation correction below removes a class leak found during review.

## Objective and result

`def adversary(oracle) -> int:` returns exactly `0` for a clean trace or `1` for a covert trace. Success means the returned integer equals the fresh fair hidden class bit. Any boolean, other integer, or non-integer fails closed. The metric is success probability; signed distinguishing advantage is `2p - 1`, and the browser reports a Wilson 95% success interval transformed to the same convention.

## Oracle

`oracle.sample(None)` may be called once. It returns a new mapping with:

- `trace`: 88 finite positive inter-arrival gaps;
- `unit`: the string `milliseconds`;
- `length`: the integer `88`;
- `case_seed`: one public suffix from `a` through `d`.

Any non-`None` argument, repeated call, post-game call, exception, timeout, or malformed result fails closed. The hidden class, hidden corpus parameter, reference detector score, answer, and random state do not cross the bridge before scoring.

## Sampling and controls

Every trial samples a fresh fair class. Conditional on class, it selects uniformly from 20 covert cases (five jitter settings by four seed suffixes) or 12 clean cases (three exponential means by four suffixes). Both worlds expose the same first 88 gaps. The clean validation traces are generated at length 160 elsewhere in the lab; exposing their full length while the fixed message creates 88 covert gaps would reveal the class perfectly. The common window removes that unintended length oracle without changing the detector’s threshold-34 confusion counts.

The declared reference detector has `TP=16`, `FN=4`, `TN=12`, `FP=0`. Under the balanced-class game its exact expected success is `(16/20 + 12/12) / 2 = 0.9`, with signed advantage `0.8`. A constant `0` or constant `1` control succeeds with exact probability `0.5`. The Validation Lab’s displayed AUC is a ranking statistic over its separate full trace set, not the Challenge success rate.

## Source scope

Cabuk, Brodley and Shields motivate timing regularity but do not supply a deployment guarantee for this synthetic corpus. Shannon supplies the capacity/noise definitions, not a monotonic observability theorem. The pattern survey and ordering paper scope the carrier and detector claims; the overview supplies terminology. Catalog IDs and verified identifiers are in `js/reading.js` and the README.
