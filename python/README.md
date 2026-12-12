# Covert Channel Studio — Python Challenge kit

This dependency-free kit mirrors the browser’s balanced timing-classification game. Each trial samples a fresh fair clean/covert bit, selects a case uniformly within that class, and gives `adversary(oracle)` one immutable 88-gap timing trace.

Run the starter or worked detector:

```sh
python3 run_game.py starters/adversary.py --trials 1000
python3 run_game.py solutions/timing_detector.py --trials 1000
```

The entry point is:

```python
def adversary(oracle) -> int:
    view = oracle.sample(None)
    return 0
```

Return exactly `0` for clean or `1` for covert. `sample(None)` may be called once and returns `trace`, `unit`, `length`, and `case_seed`. Both hidden classes expose the same 88-gap window, so length does not reveal the answer.

`labkit/game.py` independently mirrors the browser oracle. `fixtures/vectors.json` pins browser/Python cases, and `labkit/detector.py` contains the declared threshold-34 detector. The detector catches 16 of 20 covert cases and clears all 12 clean cases, for exact balanced-game expectation `0.9`; a constant bit has expectation `0.5`.
