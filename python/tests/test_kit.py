import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from labkit.detector import guess, score  # noqa: E402
from labkit.game import CLEAN_CASES, COVERT_CASES, GameError, TimingGame, build_view  # noqa: E402


class ScriptedBelow:
    def __init__(self, *values):
        self.values = list(values)

    def __call__(self, upper):
        value = self.values.pop(0)
        if not 0 <= value < upper:
            raise AssertionError(f"scripted value {value} is not below {upper}")
        return value


class KitTests(unittest.TestCase):
    def test_shared_browser_python_fixtures(self):
        fixtures = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))
        for fixture in fixtures:
            view = build_view(fixture["bit"], fixture["index"])
            self.assertEqual(view["unit"], fixture["unit"], fixture["name"])
            self.assertEqual(view["length"], fixture["length"], fixture["name"])
            self.assertEqual(view["case_seed"], fixture["case_seed"], fixture["name"])
            for actual, expected in zip(view["trace"][:8], fixture["first"]):
                self.assertAlmostEqual(actual, expected, places=9, msg=fixture["name"])
            for actual, expected in zip(view["trace"][-3:], fixture["last"]):
                self.assertAlmostEqual(actual, expected, places=9, msg=fixture["name"])
            self.assertEqual(score(view["trace"]), fixture["score"], fixture["name"])
            self.assertEqual(guess(view["trace"]), fixture["guess"], fixture["name"])

    def test_contract_types_budget_and_sticky_failure(self):
        malformed = TimingGame(ScriptedBelow(0, 0))
        with self.assertRaisesRegex(GameError, r"sample\(None\)"):
            malformed.sample(0)
        with self.assertRaisesRegex(GameError, r"sample\(None\)"):
            malformed.sample(None)
        for answer in (True, False, -1, 2, "0", None):
            invalid = TimingGame(ScriptedBelow(0, 0))
            with self.assertRaisesRegex(GameError, "integer 0 or 1"):
                invalid.finish(answer)
        repeated = TimingGame(ScriptedBelow(1, 0))
        repeated.sample(None)
        with self.assertRaisesRegex(GameError, "one sample"):
            repeated.sample(None)
        closed = TimingGame(ScriptedBelow(0, 0))
        closed.finish(0)
        with self.assertRaisesRegex(GameError, "already closed"):
            closed.sample(None)

    def test_equal_observation_lengths_remove_the_trivial_class_leak(self):
        lengths = {build_view(bit, index)["length"] for bit, cases in ((0, CLEAN_CASES), (1, COVERT_CASES)) for index in range(len(cases))}
        self.assertEqual(lengths, {88})

    def test_detector_has_independently_enumerated_balanced_success(self):
        covert_wins = sum(guess(build_view(1, index)["trace"]) == 1 for index in range(len(COVERT_CASES)))
        clean_wins = sum(guess(build_view(0, index)["trace"]) == 0 for index in range(len(CLEAN_CASES)))
        self.assertEqual((covert_wins, clean_wins), (16, 12))
        self.assertEqual((covert_wins / 20 + clean_wins / 12) / 2, 0.9)


if __name__ == "__main__":
    unittest.main()
