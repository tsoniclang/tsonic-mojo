# Numbers as text, and back.
# Structure only: every function is a stub.
# Owns: floats as text, and texts as numbers.
# Not here: whole numbers as text (`digits` in `text`).
# Design: LLD 02 section 7; part 18 of the specification has the notation. JavaScript does this itself.
# Steps: 1. `parsenumber` for whole numbers, without `atol`, which accepts more; 2. for floats: check the form, then `atof` of Mojo; 3. `textof64`: the digits of
# `String(value)` of Mojo are the shortest, and only the notation is written again (point, exponent, `-0`, `NaN`, `Infinity`); 4. `textof32`.
# Proved by: numbers/text-of-floats, text/numbers, and in test/runtime/text.mojo 1,000,000 random bits there and back.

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
