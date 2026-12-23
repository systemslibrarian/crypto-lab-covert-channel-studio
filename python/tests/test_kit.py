import json
import math
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game  # noqa: E402
from labkit.detector import guess, score  # noqa: E402
from labkit.game import (  # noqa: E402
    ARGUMENT_MESSAGE,
    CLEAN_CASES,
    COVERT_CASES,
    GUESS_MESSAGE,
    JITTER_SETTINGS,
    MEAN_SETTINGS,
    OBSERVED_GAPS,
    REPEAT_MESSAGE,
    GameError,
    TimingGame,
    build_view,
    clean_gap,
    covert_gap,
    message_bits,
)
from oracle import create_game  # noqa: E402


class ScriptedBelow:
    """Fixed answers for randbelow: first the class, then the setting, then message bits."""

    def __init__(self, *values):
        self.values = list(values)
        self.calls = []

    def __call__(self, upper):
        self.calls.append(upper)
        value = self.values.pop(0) if self.values else 0
        if not 0 <= value < upper:
            raise AssertionError(f"scripted value {value} is not below {upper}")
        return value


class CountingSeeds:
    def __init__(self):
        self.issued = []

    def __call__(self):
        seed = f"{len(self.issued):016x}"
        self.issued.append(seed)
        return seed


def game(*values):
    return TimingGame(ScriptedBelow(*values))


def program(source):
    namespace = {"__name__": "__student__"}
    exec(textwrap.dedent(source), namespace)
    return namespace["adversary"]


def success(adversary, games):
    return sum(run_game.play(adversary).won for _ in range(games)) / games


class FixtureTests(unittest.TestCase):
    def test_shared_browser_python_fixtures(self):
        fixtures = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))
        counted = {"corpus-trace": 0, "covert-gap": 0, "clean-gap": 0}
        for fixture in fixtures:
            counted[fixture["kind"]] += 1
            if fixture["kind"] == "covert-gap":
                self.assertEqual(covert_gap(fixture["message_bit"], fixture["jitter"], fixture["seed"]), fixture["gap"], fixture["name"])
                continue
            if fixture["kind"] == "clean-gap":
                self.assertEqual(clean_gap(fixture["mean"], fixture["seed"]), fixture["gap"], fixture["name"])
                continue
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
        self.assertEqual(counted, {"corpus-trace": 5, "covert-gap": 5, "clean-gap": 4})

    def test_fixed_corpus_lengths_and_detector_counts(self):
        lengths = {build_view(bit, index)["length"] for bit, cases in ((0, CLEAN_CASES), (1, COVERT_CASES)) for index in range(len(cases))}
        self.assertEqual(lengths, {88})
        covert_wins = sum(guess(build_view(1, index)["trace"]) == 1 for index in range(len(COVERT_CASES)))
        clean_wins = sum(guess(build_view(0, index)["trace"]) == 0 for index in range(len(CLEAN_CASES)))
        self.assertEqual((covert_wins, clean_wins), (16, 12))
        self.assertEqual((covert_wins / 20 + clean_wins / 12) / 2, 0.9)


class GameTests(unittest.TestCase):
    def test_trace_is_the_lab_generator_with_one_seed_per_gap(self):
        seeds = CountingSeeds()
        covert = TimingGame(ScriptedBelow(1, 2, *([1, 0] * 44)), seeds)
        self.assertEqual(covert._setting, 16)
        self.assertEqual(len(seeds.issued), OBSERVED_GAPS)
        self.assertEqual(len(set(seeds.issued)), OBSERVED_GAPS)
        expected = [covert_gap(bit, 16, seed) for bit, seed in zip([1, 0] * 44, seeds.issued)]
        self.assertEqual(covert.sample(None)["trace"], expected)

        seeds = CountingSeeds()
        clean = TimingGame(ScriptedBelow(0, 1), seeds)
        self.assertEqual(clean._setting, 180)
        self.assertEqual(clean.sample(None)["trace"], [clean_gap(180, seed) for seed in seeds.issued])

    def test_equal_windows_and_rounding(self):
        for bit in (0, 1):
            view = game(bit, 0).sample(None)
            self.assertEqual(sorted(view), ["length", "trace", "unit"])
            self.assertEqual((view["length"], len(view["trace"]), view["unit"]), (OBSERVED_GAPS, OBSERVED_GAPS, "milliseconds"))
            for gap in view["trace"]:
                self.assertGreaterEqual(gap, 1)
                self.assertEqual(math.floor(gap * 10 + 0.5) / 10, gap)

    def test_fresh_class_setting_and_trace_in_every_game(self):
        seen = set()
        traces = set()
        # 250 games: a setting with chance 1/10 is missed with probability 0.9^250, below 10^-11.
        for _ in range(250):
            fresh = create_game()
            seen.add((fresh._bit, fresh._setting))
            traces.add(tuple(fresh.sample(None)["trace"]))
        self.assertEqual(len(seen), len(JITTER_SETTINGS) + len(MEAN_SETTINGS))
        self.assertEqual(len(traces), 250)

    def test_contract_types_budget_and_sticky_failure(self):
        malformed = game(0, 0)
        with self.assertRaisesRegex(GameError, r"sample\(None\)"):
            malformed.sample(0)
        with self.assertRaisesRegex(GameError, r"sample\(None\)"):
            malformed.sample(None)
        with self.assertRaisesRegex(GameError, r"sample\(None\)"):
            malformed.finish(0)
        for answer in (True, False, -1, 2, "0", None, 1.0):
            invalid = game(0, 0)
            with self.assertRaises(GameError) as caught:
                invalid.finish(answer)
            self.assertEqual(str(caught.exception), GUESS_MESSAGE)
        repeated = game(1, 0)
        repeated.sample(None)
        with self.assertRaisesRegex(GameError, "one oracle.sample"):
            repeated.sample(None)
        with self.assertRaisesRegex(GameError, "one oracle.sample"):
            repeated.finish(1)
        closed = game(0, 0)
        closed.finish(0)
        with self.assertRaisesRegex(GameError, "already closed"):
            closed.sample(None)
        with self.assertRaisesRegex(GameError, "already closed"):
            closed.finish(0)

    def test_each_win_condition_and_result_text(self):
        for bit in (0, 1):
            right = game(bit, 4 if bit else 2).finish(bit)
            self.assertEqual((right.won, right.title), (True, "Correct timing class"))
            wrong = game(bit, 4 if bit else 2).finish(1 - bit)
            self.assertEqual((wrong.won, wrong.title), (False, "Incorrect timing class"))
        self.assertEqual(game(1, 4).finish(0).detail, "Your program called the trace clean. It was covert, jitter 45 ms.")
        self.assertEqual(game(0, 0).finish(1).detail, "Your program called the trace covert. It was clean, mean gap 120 ms.")

    def test_clean_gaps_are_off_the_generator_grid(self):
        on_grid = 0
        for index in range(300):
            mean = MEAN_SETTINGS[index % 3]
            gap = clean_gap(mean, f"grid{index}")
            scaled = math.exp(-gap / mean) * 2**32
            on_grid += abs(scaled - round(scaled)) < 1e-3
        self.assertLess(on_grid, 3)


class OracleTests(unittest.TestCase):
    def test_program_gets_only_sample(self):
        oracle, _, _ = run_game.open_oracle(game(1, 0))
        self.assertEqual(dir(oracle), ["sample"])
        for name in ("_bit", "bit", "_setting", "finish", "_view", "_sampled"):
            with self.assertRaises(AttributeError):
                getattr(oracle, name)
        with self.assertRaises(AttributeError):
            oracle.finish = lambda answer: True
        reader = program("""
            def adversary(oracle) -> int:
                return getattr(oracle, "bit", getattr(oracle, "_bit", 0))
        """)
        self.assertLess(abs(success(reader, 400) - 0.5), 0.125)

    def test_replies_arrive_as_on_the_page(self):
        # A covert trace without jitter has only whole numbers: JavaScript sends 100, not 100.0.
        seen = {}

        def adversary(oracle):
            seen.update(oracle.sample(None))
            return 1

        self.assertTrue(run_game.play(adversary, game(1, 0)).won)
        self.assertEqual({type(gap) for gap in seen["trace"]}, {int})
        self.assertEqual(set(seen["trace"]) <= {100, 300}, True)
        self.assertEqual((seen["unit"], seen["length"]), ("milliseconds", OBSERVED_GAPS))
        seen.clear()
        self.assertTrue(run_game.play(adversary, game(1, 4)).won)
        for gap in seen["trace"]:
            self.assertIs(type(gap), int if float(gap).is_integer() else float)

    def test_arguments_travel_as_on_the_page(self):
        for call in ("oracle.sample()", "oracle.sample(None, None)", "oracle.sample(0)", "oracle.sample(False)", "oracle.sample([])", "oracle.sample('None')"):
            misuse = program(f"""
                def adversary(oracle) -> int:
                    {call}
                    return 0
            """)
            with self.assertRaises(GameError) as caught:
                run_game.play(misuse, game(0, 0))
            self.assertEqual(str(caught.exception), ARGUMENT_MESSAGE, call)
        unsendable = program("""
            def adversary(oracle) -> int:
                oracle.sample(object())
                return 0
        """)
        with self.assertRaisesRegex(GameError, "cannot send a value of type object"):
            run_game.play(unsendable, game(0, 0))

    def test_caught_refusal_still_ends_the_game(self):
        sneaky = program("""
            def adversary(oracle) -> int:
                oracle.sample(None)
                try:
                    oracle.sample(None)
                except Exception:
                    pass
                return 1
        """)
        with self.assertRaises(GameError) as caught:
            run_game.play(sneaky, game(1, 0))
        self.assertEqual(str(caught.exception), REPEAT_MESSAGE)
        # A value the page cannot send never reaches the game, and still ends it.
        unsendable = program("""
            def adversary(oracle) -> int:
                try:
                    oracle.sample({1: 2})
                except Exception:
                    pass
                return 1
        """)
        with self.assertRaisesRegex(GameError, "Dictionary keys must be plain strings"):
            run_game.play(unsendable, game(1, 0))

    def test_answers_are_read_as_the_page_reads_them(self):
        class Sly(int):
            def __eq__(self, other):
                return True

            __hash__ = int.__hash__

        for answer, expected in ((True, 1), (False, 0), (1, 1), (0, 0), (Sly(1), 1), (Sly(0), 0)):
            outcome = run_game.play(lambda oracle, a=answer: a, game(expected, 0))
            self.assertTrue(outcome.won, repr(answer))
        for answer in (2, -1, 1.0, "1", [1], Sly(5)):
            with self.assertRaises(GameError) as caught:
                run_game.play(lambda oracle, a=answer: a, game(1, 0))
            self.assertEqual(str(caught.exception), GUESS_MESSAGE, repr(answer))
        with self.assertRaisesRegex(GameError, "without returning anything"):
            run_game.play(lambda oracle: None, game(1, 0))

    def test_exit_async_and_forgotten_await(self):
        with self.assertRaisesRegex(GameError, "called exit"):
            run_game.play(program("""
                def adversary(oracle) -> int:
                    raise SystemExit(0)
            """), game(0, 0))
        awaited = program("""
            async def adversary(oracle) -> int:
                view = await oracle.sample(None)
                return 1 if len(view["trace"]) == 88 else 0
        """)
        self.assertTrue(run_game.play(awaited, game(1, 0)).won)
        forgotten = program("""
            async def adversary(oracle) -> int:
                oracle.sample(None)
                return 1
        """)
        with self.assertRaisesRegex(GameError, "Await every oracle.sample"):
            run_game.play(forgotten, game(1, 0))


class ResultTests(unittest.TestCase):
    def test_solution_wins_about_089_and_constant_control_about_half(self):
        # 300 games: p = 0.888 (20,000 simulated traces per setting); five standard
        # deviations is about 0.09. The constant answer: p = 0.5, about 0.14.
        solution = program((ROOT / "solutions" / "timing_detector.py").read_text(encoding="utf-8"))
        self.assertGreater(success(solution, 300), 0.79)
        control = program((ROOT / "starters" / "adversary.py").read_text(encoding="utf-8"))
        self.assertLess(abs(success(control, 300) - 0.5), 0.145)

    def test_programs_without_the_idea_stay_at_chance(self):
        fixed_corpus = program("""
            def adversary(oracle) -> int:
                from labkit.game import COVERT_CASES, covert_trace
                trace = oracle.sample(None)["trace"]
                for jitter, suffix in COVERT_CASES:
                    if [round(g, 1) for g in covert_trace(jitter, suffix)[:5]] == trace[:5] and jitter:
                        return 1
                return 0
        """)
        known_message = program("""
            from labkit.game import message_bits
            def adversary(oracle) -> int:
                trace = oracle.sample(None)["trace"]
                decoded = [1 if g >= 200 else 0 for g in trace]
                return 1 if sum(a != b for a, b in zip(decoded, message_bits())) <= 12 else 0
        """)
        grid = program("""
            import math
            def adversary(oracle) -> int:
                trace = oracle.sample(None)["trace"]
                for mean in (120, 180, 240):
                    hits = sum(abs(v - round(v)) < 1e-3 for v in (math.exp(-g / mean) * 2**32 for g in trace[:20]))
                    if hits >= 10:
                        return 0
                return 1
        """)
        for name, cheat in (("fixed corpus", fixed_corpus), ("known message", known_message), ("generator grid", grid)):
            self.assertLess(abs(success(cheat, 400) - 0.5), 0.125, name)
        self.assertEqual(len(message_bits()), OBSERVED_GAPS)


class CommandTests(unittest.TestCase):
    def run_command(self, *arguments):
        return subprocess.run([sys.executable, "run_game.py", *arguments], cwd=ROOT, capture_output=True, text=True, timeout=120)

    def test_run_game_command(self):
        done = self.run_command("starters/adversary.py", "--trials", "12")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("/12 correct; success rate", done.stdout)
        self.assertIn("game 12:", done.stdout)
        with tempfile.TemporaryDirectory() as folder:
            broken = Path(folder) / "broken.py"
            broken.write_text("def adversary(oracle) -> int:\n    oracle.sample(None)\n    return 2\n", encoding="utf-8")
            stopped = self.run_command(str(broken), "--trials", "5")
        self.assertEqual(stopped.returncode, 1)
        self.assertIn(f"game 1: error: {GUESS_MESSAGE}", stopped.stdout)
        self.assertIn("The run stopped after 0 completed games", stopped.stdout)
        refused = self.run_command("starters/adversary.py", "--trials", "0")
        self.assertNotEqual(refused.returncode, 0)


if __name__ == "__main__":
    unittest.main()
