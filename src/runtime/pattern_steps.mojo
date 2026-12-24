# From the text of a pattern to the steps of its search.
# Structure only: every function is a stub.
# Owns: from the text of a pattern that is right, and its flags, to the list of steps.
# Not here: whether the pattern is right (the reader of the shared compiler), the search (`pattern_search`).
# Design: LLD 04 section 13, "Steps". tsonic-js has no such file: JavaScript has an engine. The steps are `UInt32`: a kind and its numbers.
# Steps: 1. a constant for each kind of step, shared with `pattern_search`; 2. characters, `.`, sets with sorted ranges; 3. groups and `|` as forks;
# 4. repetitions with a counter; 5. `^`, `$`, `\b`, references back, looks ahead and behind (behind in the other direction); 6. `i` folds here.
# Proved by: patterns/*, and one test for each kind of step.

from .fault import missing


def patternsteps(source: String, flags: String) -> List[UInt32]:
    """The steps of a pattern that is right. The search of `pattern_search` is the only reader. It runs also at compile time."""
    missing("patternsteps")


def patterngroups(source: String) -> UInt32:
    """How many groups the pattern has."""
    missing("patterngroups")


def patternnames(source: String) -> List[String]:
    """The name of each group, empty for one without a name."""
    missing("patternnames")
