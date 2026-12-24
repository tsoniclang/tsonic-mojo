# The search of a pattern in a text.

from .fault import missing


def findmatch(steps: Span[UInt32, ImmUnsafeAnyOrigin], groups: UInt32, text: String, start: Int, mut ranges: List[Int32]) -> Bool:
    """The first match from `start` on. `ranges` gets start and end of the match and of each group in bytes, or -1."""
    missing("findmatch")
