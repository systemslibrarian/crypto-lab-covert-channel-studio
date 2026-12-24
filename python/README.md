# Covert Channel Studio — Python Challenge kit

This kit plays the same timing game as the Challenge on the page, on your own computer. It needs Python 3.10 or newer and nothing else.

## Start here

```sh
python3 run_game.py starters/adversary.py --trials 1000
python3 run_game.py solutions/timing_detector.py --trials 1000
```

Write your detector in a copy of `starters/adversary.py` and run it the same way. With 20 trials or fewer, `run_game.py` also prints the result of every game.

## The game

You are the defender. In every game the lab flips a fair coin:

- **0, clean:** ordinary bursty traffic. Every gap is random (exponential), with a mean of 120, 180 or 240 ms.
- **1, covert:** the lab's covert timing sender. It sends new random message bits: a short gap of 100 ms means 0, a long gap of 300 ms means 1. Every gap gets random jitter with a standard deviation of 0, 8, 16, 28 or 45 ms.

The lab picks the setting at random after the coin. Every trace has exactly 88 gaps, every gap is new and random, and every gap is rounded to 0.1 ms (and is at least 1 ms).

Your program:

```python
def adversary(oracle) -> int:
    view = oracle.sample(None)
    trace = view["trace"]  # 88 gaps in milliseconds
    return 0
```

- `oracle.sample(None)` may be called once per game. It returns a dict with `trace` (a list of 88 numbers), `unit` (`"milliseconds"`) and `length` (`88`).
- Return `1` for covert or `0` for clean. `True` and `False` count as `1` and `0`, as on the page.
- The game ends with an error, and the run stops with no success rate, if your program calls `sample` a second time or with anything other than `None`, returns anything else, raises an error or calls `exit()`. This also happens when your program catches the error. As on the page, a program that uses more than 4 seconds in one game is stopped too.

You win a game when your answer is the hidden class. A program that always returns the same answer wins half of the games.

## Predictions

- The lab's own detector (`solutions/timing_detector.py`, threshold 34) has a success rate of about 0.89 (signed advantage 2p − 1 about 0.78). In 20,000 simulated traces per setting it caught every covert trace without jitter, about 99 in 100 at 8 ms, 91 in 100 at 16 ms, 83 in 100 at 28 ms and only 16 in 100 at 45 ms, and it called almost no clean trace covert.
- A constant answer has a success rate of 0.5.
- Can you do better at 45 ms jitter? Look at how many very short and very long gaps each kind of trace has.

## What is in the kit

- `run_game.py` plays fresh games and prints the success rate with a Wilson 95% interval. Your program receives an oracle with the method `sample` and nothing else.
- `starters/adversary.py` is the starter. `solutions/timing_detector.py` is the worked solution.
- `labkit/detector.py` is a Python copy of the lab's timing detector.
- `labkit/game.py` makes the games, with the lab's own generator (mulberry32 with a fresh seed for every gap). It also rebuilds the Validation Lab's fixed 32-trace corpus, which the game does not use.
- `labkit/separate_process.py` runs your program in its own Python process.
- `labkit/helpers.py` has the same helpers as the page (`hex`, `xor`, `blocks`, `concat`, `equal`, `complement`, `fill`).
- `fixtures/vectors.json` holds values that the page's tests and this kit's tests both reproduce.
- `tests/` checks the kit: `python3 -m unittest discover -s tests`.

As on the page, your program runs in its own Python process. The hidden class stays in the other process.
