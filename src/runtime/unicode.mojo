# Tables of Unicode 17.0.
# Structure only: every function is a stub, until scripts/unicode.mjs writes this file.
# Owns: the characters of each property, white space, case and simple case folding of Unicode 17.0.
# Not here: what is done with a text (`text`), the numbers of the properties (`propertyset` gets the number that the reader of patterns gives).
# Design: LLD 04 section 13, LLD 02 section 7. The tables come from scripts/unicode.mjs of the shared compiler, `unicode()`.
# Steps: 1. a table is one `StaticString` with ranges as fixed groups of bytes, because Mojo compiles a long text faster than a long list; 2. a
# binary search for `whitespace`, `casedcode`, `ignorablecode`; 3. rows with one to three characters for the cases; 4. `propertyset`.
# Proved by: text/members:upper-and-lower-case, patterns/properties*, test/runtime/unicode.mojo against all characters.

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
