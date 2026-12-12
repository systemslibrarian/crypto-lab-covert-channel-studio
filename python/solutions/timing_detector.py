from labkit.detector import guess


def adversary(oracle) -> int:
    view = oracle.sample(None)
    return guess(view["trace"])
