# The search of a pattern in a text.
# Structure only: `findmatch` is a stub.
# Owns: one search from a place in a text.
# Not here: what is done with the match (`pattern`), the form of the steps (`pattern_steps`).
# Design: LLD 04 section 13, "Search". tsonic-js has no such file: JavaScript has an engine.
# Steps: 1. a loop over the steps with a list of open forks on the heap, never recursion; 2. ranges of groups are put back at a fork; 3. a repetition that
# matched nothing ends; 4. looks as a search of their own; 5. the next start is the next character, never inside of one.
# Proved by: patterns/*, a text of 1,000,000 characters, 256 nested groups.

from .fault import missing


def findmatch(steps: Span[UInt32, ImmUnsafeAnyOrigin], groups: UInt32, text: String, start: Int, mut ranges: List[Int32]) -> Bool:
    """The first match from `start` on. `ranges` gets start and end of the match and of each group in bytes, or -1."""
    missing("findmatch")
