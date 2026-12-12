"""Independent Python port of the lab's declared timing detector."""

from collections import Counter
from math import floor, log2, sqrt

THRESHOLD = 34


def mean(values):
    return sum(values) / len(values) if values else 0.0


def stdev(values):
    if not values:
        return 0.0
    average = mean(values)
    return sqrt(sum((value - average) ** 2 for value in values) / len(values))


def two_level(values):
    low, high = min(values), max(values)
    if low == high:
        return 0.0, 0.0
    c0 = low + (high - low) * 0.25
    c1 = low + (high - low) * 0.75
    for _ in range(16):
        group0 = [value for value in values if abs(value - c0) <= abs(value - c1)]
        group1 = [value for value in values if abs(value - c0) > abs(value - c1)]
        next0 = mean(group0) if group0 else c0
        next1 = mean(group1) if group1 else c1
        if next0 == c0 and next1 == c1:
            break
        c0, c1 = next0, next1
    separation = abs(c1 - c0)
    within = mean([min(abs(value - c0), abs(value - c1)) for value in values])
    tolerance = max(1.0, separation * 0.2)
    fit = sum(min(abs(value - c0), abs(value - c1)) <= tolerance for value in values) / len(values)
    bimodality = max(0.0, min(1.0, 1 - (within / separation) / 0.25)) if separation else 0.0
    return fit, bimodality


def quantile_symbols(values, bins=5):
    symbols = [0] * len(values)
    for rank, (_, index) in enumerate(sorted((value, index) for index, value in enumerate(values))):
        symbols[index] = min(bins - 1, (bins * rank) // len(values))
    return symbols


def pattern_entropy(symbols, size):
    windows = len(symbols) - size + 1
    counts = Counter(tuple(symbols[index:index + size]) for index in range(windows))
    entropy = -sum((count / windows) * log2(count / windows) for count in counts.values())
    unique = sum(count == 1 for count in counts.values()) / windows
    return entropy, unique


def corrected_conditional_entropy(values):
    symbols = quantile_symbols(values)
    first, _ = pattern_entropy(symbols, 1)
    previous = 0.0
    result = float("inf")
    for size in range(1, 6):
        entropy, unique = pattern_entropy(symbols, size)
        result = min(result, entropy - previous + unique * first)
        previous = entropy
    return result


def regularity(values, window=10):
    sigmas = [stdev(values[index:index + window]) for index in range(0, len(values) - window + 1, window)]
    differences = [
        abs(sigmas[left] - sigmas[right]) / sigmas[left]
        for left in range(len(sigmas))
        for right in range(left + 1, len(sigmas))
        if sigmas[left] > 0
    ]
    return stdev(differences) if differences else 0.0


def score(trace):
    fit, bimodality = two_level(trace)
    cce_value = max(0.0, min(1.0, 1 - corrected_conditional_entropy(trace) / 1.5))
    regularity_value = max(0.0, min(1.0, 1 - regularity(trace) / 0.2))
    contributions = [
        (cce_value, 1.0),
        (regularity_value, 0.9),
        (bimodality, 0.7),
        (fit if len(trace) >= 8 and bimodality > 0.3 else 0.0, 0.4),
    ]
    raw = 100 * sum(value * weight for value, weight in contributions) / sum(weight for _, weight in contributions)
    return floor(raw + 0.5)


def guess(trace):
    return int(score(trace) >= THRESHOLD)
