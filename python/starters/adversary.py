def adversary(oracle) -> int:
    view = oracle.sample(None)
    trace = view["trace"]
    # TODO: decide whether the trace is covert (1) or clean (0).
    _ = trace
    return 0
