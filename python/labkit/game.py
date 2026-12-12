"""Native mirror of the Covert Channel Studio timing game."""

import copy
import math
import secrets

COVERT_CASES = tuple((jitter, suffix) for jitter in (0, 8, 16, 28, 45) for suffix in "abcd")
CLEAN_CASES = tuple((mean, suffix) for mean in (120, 180, 240) for suffix in "abcd")


class GameError(Exception):
    """A fail-closed game contract violation."""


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
    rng = Mulberry32(f"v:tm:c:{jitter}:{suffix}")
    arrival = 0.0
    arrivals = [arrival]
    for bit in message_bits():
        gap = (300 if bit else 100) + (rng.gaussian() * jitter if jitter else 0)
        arrival += max(1, gap)
        arrivals.append(arrival)
    return [arrivals[index + 1] - arrivals[index] for index in range(len(arrivals) - 1)]


def clean_trace(mean, suffix):
    rng = Mulberry32(f"v:tm:n:{mean}:{suffix}")
    return [max(1, -mean * math.log(max(1e-9, rng.next()))) for _ in range(160)][:88]


def build_view(bit, index):
    if type(bit) is not int or bit not in (0, 1):
        raise GameError("The hidden class must be 0 or 1.")
    cases = COVERT_CASES if bit else CLEAN_CASES
    if type(index) is not int or not 0 <= index < len(cases):
        raise GameError("The case index is outside the validation corpus.")
    parameter, suffix = cases[index]
    trace = covert_trace(parameter, suffix) if bit else clean_trace(parameter, suffix)
    return {"trace": trace, "unit": "milliseconds", "length": len(trace), "case_seed": suffix}


class TimingGame:
    """One balanced-class game with one immutable public sample."""

    def __init__(self, randbelow=None):
        self._randbelow = randbelow or secrets.randbelow
        self.bit = self._randbelow(2)
        cases = COVERT_CASES if self.bit else CLEAN_CASES
        self.index = self._randbelow(len(cases))
        self._view = build_view(self.bit, self.index)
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
            raise GameError("This game is already closed.")

    def sample(self, argument):
        self._check_open()
        if argument is not None:
            self._fail(GameError("Call sample(None)."))
        if self._sampled:
            self._fail(GameError("This game allows one sample(None) call."))
        self._sampled = True
        return copy.deepcopy(self._view)

    def finish(self, answer):
        self._check_open()
        if type(answer) is not int or answer not in (0, 1):
            self._fail(GameError("adversary(oracle) must return the integer 0 or 1."))
        self._closed = True
        return answer == self.bit
