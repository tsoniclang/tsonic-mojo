# Tables of Unicode 17.0. scripts/unicode.mjs will write this file from the tables of the shared compiler.

from .fault import missing


def whitespace(code: UInt32) -> Bool:
    """White_Space: 25 characters."""
    missing("whitespace")


def uppercode(code: UInt32, mut into: List[UInt32]):
    """Adds the full upper case of the character: one to three."""
    missing("uppercode")


def lowercode(code: UInt32, mut into: List[UInt32]):
    """The same for the lower case, without the rule for the final sigma."""
    missing("lowercode")


def casedcode(code: UInt32) -> Bool:
    """Cased, for the final sigma."""
    missing("casedcode")


def ignorablecode(code: UInt32) -> Bool:
    """Case_Ignorable, for the final sigma."""
    missing("ignorablecode")


def foldcode(code: UInt32) -> UInt32:
    """The character that stands for all that are the same with the flag `i`."""
    missing("foldcode")


def propertyset(number: UInt32) -> Span[UInt32, ImmStaticOrigin]:
    """The first and the last character of each range of a property, in their order."""
    missing("propertyset")
