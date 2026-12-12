"""Public constructor for the timing Challenge."""

from labkit.game import TimingGame, build_view


def create_game(randbelow=None):
    return TimingGame() if randbelow is None else TimingGame(randbelow)


__all__ = ["create_game", "build_view"]
