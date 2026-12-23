# The error of every function that can fail, and the failures of the language.

from std.sys import exit, stderr


struct Failure(Copyable, Movable):
    """An error with its text and the place in the source where it was made, such as `main.ts:3:9`."""

    var text: String
    var place: StaticString

    def __init__(out self, var text: String, place: StaticString):
        self.text = text^
        self.place = place


# The texts are the same on every target. They are constants, so an error of the language needs no memory.


@no_inline
def divisor(place: StaticString) -> Failure:
    return Failure("ZeroDivisor", place)


@no_inline
def overflow(place: StaticString) -> Failure:
    return Failure("Overflow", place)


@no_inline
def shiftrange(place: StaticString) -> Failure:
    return Failure("ShiftRange", place)


@no_inline
def conversion(place: StaticString) -> Failure:
    return Failure("ConversionRange", place)


@no_inline
def bounds(place: StaticString) -> Failure:
    return Failure("Bounds", place)


def report(failure: Failure):
    """The end of a program whose error nobody caught."""
    print("Error:", failure.text, file=stderr)
    print("    at", failure.place, file=stderr)
    exit(1)
