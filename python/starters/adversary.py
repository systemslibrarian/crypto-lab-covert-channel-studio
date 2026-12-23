def adversary(oracle) -> int:
    view = oracle.sample(None)  # one call per game
    trace = view["trace"]  # 88 gaps between packets, in milliseconds (steps of 0.1 ms)
    # print(trace[:10])  # look at a few gaps first
    # TODO: return 1 if the gaps look like the covert sender, 0 if they look like ordinary traffic.
    return 0
