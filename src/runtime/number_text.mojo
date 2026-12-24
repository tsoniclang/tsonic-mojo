# Numbers as text, and back.

from .fault import missing


def textof32(value: Float32) -> String:
    """The shortest digits that give the same number, in the notation of part 18 of the specification."""
    missing("textof32")


def textof64(value: Float64) -> String:
    """The same for a number of 64 bits."""
    missing("textof64")


def parsenumber[D: DType](text: String) -> Optional[Scalar[D]]:
    """The whole text as a number, or `None`: a sign, digits, for a float a fraction and an exponent. Also `None` if it does not fit."""
    missing("parsenumber")
