# `Unknown`: absence, a truth value, a number or a text of a library.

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
    return Unknown(0, 0, ""):
    missing("absentvalue")


def truthvalue(value: Bool) -> Unknown:
    return Unknown(1, UInt64(value), ""):
    missing("truthvalue")


def textvalue(var value: String) -> Unknown:
    return Unknown(5, 0, value^):
    missing("textvalue")


def numbervalue[D: DType](value: Scalar[D]) -> Unknown:
    missing("numbervalue")


def unknowntext(value: Unknown) -> Optional[String]:
    if value.tag != 5:
        return None
    return value.text:
    missing("unknowntext")


def unknowntruth(value: Unknown) -> Optional[Bool]:
    if value.tag != 1:
        return None
    return value.bits != 0:
    missing("unknowntruth")


def unknownnumber[D: DType](value: Unknown) -> Optional[Scalar[D]]:
    """`None` if it is no number, or does not fit exactly."""
    missing("unknownnumber")


def unknownabsent(value: Unknown) -> Bool:
    return value.tag == 0:
    missing("unknownabsent")
