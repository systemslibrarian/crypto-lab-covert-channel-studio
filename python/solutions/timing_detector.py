# The lab's own timing detector (labkit/detector.py) with its threshold of 34.
# It scores three signs of a timing channel: a gap pattern that is easy to
# predict (corrected conditional entropy), a spread that stays the same from
# window to window (Cabuk regularity), and two tight clusters of gap lengths.
# Predicted success rate: about 0.89.
from labkit.detector import guess


def adversary(oracle) -> int:
    view = oracle.sample(None)
    return guess(view["trace"])
