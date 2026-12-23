"""Native mirror of the Covert Channel Studio timing game.

For this classroom game only. Mulberry32 is the lab's teaching generator, not a
secure one. The game draws the hidden class, the setting, the message bits and
one seed for every gap with the `secrets` module, exactly as the page draws them
with crypto.getRandomValues.
"""

import copy
import math
import secrets
from collections import namedtuple

OBSERVED_GAPS = 88
RESOLUTION_MS = 0.1
SHORT_MS = 100
LONG_MS = 300
JITTER_SETTINGS = (0, 8, 16, 28, 45)
MEAN_SETTINGS = (120, 180, 240)

# The Validation Lab's fixed 32-case corpus. The game does not draw from it.
COVERT_CASES = tuple((jitter, suffix) for jitter in JITTER_SETTINGS for suffix in "abcd")
CLEAN_CASES = tuple((mean, suffix) for mean in MEAN_SETTINGS for suffix in "abcd")

# The same words as the page (js/challenge/timing-game.js).
GUESS_MESSAGE = "adversary(oracle) must return the number 0 or 1."
ARGUMENT_MESSAGE = "Call oracle.sample(None), with None and nothing else."
REPEAT_MESSAGE = "This game allows one oracle.sample(None) call."
CLOSED_MESSAGE = "This game is already closed."

Outcome = namedtuple("Outcome", "won title detail")


class GameError(Exception):
    """A broken game rule. The first one ends the game."""


class Mulberry32:
    """The lab's deterministic fixture RNG, not a security RNG."""

    def __init__(self, seed):
        state = 0x811C9DC5
        for byte in str(seed).encode("ascii"):
            state = ((state ^ byte) * 0x01000193) & 0xFFFFFFFF
        self.state = state
        self.spare = None

    def next(self):
        self.state = (self.state + 0x6D2B79F5) & 0xFFFFFFFF
        value = ((self.state ^ (self.state >> 15)) * (1 | self.state)) & 0xFFFFFFFF
        value = ((value + (((value ^ (value >> 7)) * (61 | value)) & 0xFFFFFFFF)) ^ value) & 0xFFFFFFFF
        return ((value ^ (value >> 14)) & 0xFFFFFFFF) / 4294967296

    def gaussian(self):
        if self.spare is not None:
            value, self.spare = self.spare, None
            return value
        first = self.next()
        while first <= 2.220446049250313e-16:
            first = self.next()
        second = self.next()
        magnitude = math.sqrt(-2 * math.log(first))
        self.spare = magnitude * math.sin(2 * math.pi * second)
        return magnitude * math.cos(2 * math.pi * second)


def message_bits():
    return [(byte >> shift) & 1 for byte in b"HELLO WORLD" for shift in range(7, -1, -1)]


def covert_trace(jitter, suffix):
    """One trace of the fixed corpus: the message HELLO WORLD with seed v:tm:c:..."""
    rng = Mulberry32(f"v:tm:c:{jitter}:{suffix}")
    arrival = 0.0
    arrivals = [arrival]
    for bit in message_bits():
        gap = (LONG_MS if bit else SHORT_MS) + (rng.gaussian() * jitter if jitter else 0)
        arrival += max(1, gap)
        arrivals.append(arrival)
    return [arrivals[index + 1] - arrivals[index] for index in range(len(arrivals) - 1)]


def clean_trace(mean, suffix):
    """One trace of the fixed corpus: 88 exponential gaps with seed v:tm:n:..."""
    rng = Mulberry32(f"v:tm:n:{mean}:{suffix}")
    return [max(1, -mean * math.log(max(1e-9, rng.next()))) for _ in range(160)][:OBSERVED_GAPS]


def build_view(bit, index):
    """A trace of the Validation Lab's fixed corpus (used by the fixture test)."""
    if type(bit) is not int or bit not in (0, 1):
        raise GameError("The hidden class must be 0 or 1.")
    cases = COVERT_CASES if bit else CLEAN_CASES
    if type(index) is not int or not 0 <= index < len(cases):
        raise GameError("The case index is outside the validation corpus.")
    parameter, suffix = cases[index]
    trace = covert_trace(parameter, suffix) if bit else clean_trace(parameter, suffix)
    return {"trace": trace, "unit": "milliseconds", "length": len(trace), "case_seed": suffix}


def round_gap(gap):
    """Round to 0.1 ms as JavaScript's Math.round(gap * 10) / 10 does."""
    return math.floor(gap * 10 + 0.5) / 10


def covert_gap(message_bit, jitter, seed):
    """One gap of the covert encoder: 100 or 300 ms plus Gaussian jitter, at least 1 ms."""
    rng = Mulberry32(seed)
    gap = (LONG_MS if message_bit else SHORT_MS) + (rng.gaussian() * jitter if jitter > 0 else 0)
    return round_gap(max(1, gap))


def clean_gap(mean, seed):
    """One gap of ordinary bursty traffic: exponential with this mean, at least 1 ms."""
    rng = Mulberry32(seed)
    return round_gap(max(1, -mean * math.log(max(1e-9, rng.next()))))


def fresh_seed():
    return secrets.token_hex(8)


def setting_text(bit, setting):
    return f"covert, jitter {setting} ms" if bit else f"clean, mean gap {setting} ms"


class TimingGame:
    """One game: a fair hidden class, one setting, 88 fresh gaps and one sample call."""

    def __init__(self, randbelow=None, seed=None):
        below = randbelow or secrets.randbelow
        make_seed = seed or fresh_seed
        self._bit = below(2)
        settings = JITTER_SETTINGS if self._bit else MEAN_SETTINGS
        self._setting = settings[below(len(settings))]
        trace = []
        for _ in range(OBSERVED_GAPS):
            gap_seed = make_seed()
            if self._bit:
                trace.append(covert_gap(below(2), self._setting, gap_seed))
            else:
                trace.append(clean_gap(self._setting, gap_seed))
        self._view = {"trace": trace, "unit": "milliseconds", "length": len(trace)}
        self._sampled = False
        self._closed = False
        self._failure = None

    def _fail(self, error):
        if self._failure is None:
            self._failure = error if isinstance(error, GameError) else GameError(str(error))
        raise self._failure

    def _check_open(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError(CLOSED_MESSAGE)

    def sample(self, argument):
        self._check_open()
        if argument is not None:
            self._fail(GameError(ARGUMENT_MESSAGE))
        if self._sampled:
            self._fail(GameError(REPEAT_MESSAGE))
        self._sampled = True
        return copy.deepcopy(self._view)

    def finish(self, answer):
        self._check_open()
        if type(answer) is not int or answer not in (0, 1):
            self._fail(GameError(GUESS_MESSAGE))
        self._closed = True
        won = answer == self._bit
        return Outcome(
            won,
            "Correct timing class" if won else "Incorrect timing class",
            f"Your program called the trace {'covert' if answer else 'clean'}. "
            f"It was {setting_text(self._bit, self._setting)}.",
        )
