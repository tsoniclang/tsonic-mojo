# `Unknown`: absence, a truth value, a number or a text of a library.
# Structure only: `unknownnumber` compares nothing yet.
# Owns: how an `Unknown` is stored, and the questions to it.
# Design: LLD 02 section 2, LLD 06 section 10; part 15, section 6 of the specification.
# Steps: 1. `unknownnumber`: convert to the type and back, and give `None` if the number changed (`runtime/number`, `narrow`); 2. a handle of a
# library with a function that counts, with slice 10.
# Proved by: unknown/values, and a new file test/runtime/unknown.mojo.

from std.memory import bitcast

from .fault import missing


struct Unknown(Copyable):
    # 0 absence, 1 a truth value, 2 a signed and 3 an unsigned integer, 4 a float, 5 a text.
    var tag: UInt32
    var bits: UInt64
    var text: String

    def __init__(out self, tag: UInt32, bits: UInt64, var text: String):
        self.tag = tag
        self.bits = bits
        self.text = text^


def absentvalue() -> Unknown:
    return Unknown(0, 0, "")


def truthvalue(value: Bool) -> Unknown:
    return Unknown(1, UInt64(value), "")


def textvalue(var value: String) -> Unknown:
    return Unknown(5, 0, value^)


def numbervalue[D: DType](value: Scalar[D]) -> Unknown:
    comptime if D.is_floating_point():
        return Unknown(4, bitcast[DType.uint64](Float64(value)), "")
    elif D.is_unsigned():
        return Unknown(3, UInt64(value), "")
    else:
        return Unknown(2, UInt64(Int64(value)), "")


def unknowntext(value: Unknown) -> Optional[String]:
    if value.tag != 5:
        return None
    return value.text


def unknowntruth(value: Unknown) -> Optional[Bool]:
    if value.tag != 1:
        return None
    return value.bits != 0


def unknownnumber[D: DType](value: Unknown) -> Optional[Scalar[D]]:
    """`None` if it is no number, or does not fit exactly."""
    missing("unknownnumber")


def unknownabsent(value: Unknown) -> Bool:
    return value.tag == 0
