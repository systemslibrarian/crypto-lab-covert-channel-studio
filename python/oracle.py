"""Public constructor for the timing Challenge."""

from labkit.game import TimingGame, build_view


def create_game(randbelow=None, seed=None):
    """A fresh game. The two arguments are only for tests that need fixed draws."""
    return TimingGame(randbelow, seed)


__all__ = ["create_game", "build_view"]
