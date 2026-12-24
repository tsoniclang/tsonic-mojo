# From the text of a pattern to the steps of its search.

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
