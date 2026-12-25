# Numbers as text, and back. Whole numbers as text are `digits` in `text`.

from std.math import isfinite

from .text import madetext


def textof32(value: Float32) -> String:
    """The shortest digits that give the same number, in the notation of part 18 of the specification."""
    return notation(String(value))


def textof64(value: Float64) -> String:
    """The same for a number of 64 bits."""
    return notation(String(value))


def notation(text: String) -> String:
    """The digits are those of Mojo. The point and the exponent are written again."""
    var bytes = text.as_bytes()
    var negative = bytes.unsafe_get(0) == 0x2D
    var at = 1 if negative else 0
    if bytes.unsafe_get(at) == 0x6E:
        return "NaN"
    if bytes.unsafe_get(at) == 0x69:
        return "-Infinity" if negative else "Infinity"
    var digits = List[UInt8](capacity=20)
    # The place of the point, counted from the first digit that is kept.
    var point = 0
    var behind = False
    while at < len(bytes) and bytes.unsafe_get(at) != 0x65:
        var byte = bytes.unsafe_get(at)
        at += 1
        if byte == 0x2E:
            behind = True
            continue
        if len(digits) != 0 or byte != 0x30:
            digits.append(byte)
            point += 0 if behind else 1
        elif behind:
            point -= 1
    if at < len(bytes):
        point += exponentof(text, at + 1)
    while len(digits) != 0 and digits.unsafe_get(len(digits) - 1) == 0x30:
        _ = digits.pop()
    var written = List[UInt8](capacity=32)
    if negative:
        written.append(0x2D)
    if len(digits) == 0:
        written.append(0x30)
    elif point > 21 or point <= -6:
        withexponent(written, digits, point - 1)
    else:
        withoutexponent(written, digits, point)
    return madetext(written)


def exponentof(text: String, start: Int) -> Int:
    var bytes = text.as_bytes()
    var negative = bytes.unsafe_get(start) == 0x2D
    var value = 0
    for at in range(start, len(bytes)):
        var byte = bytes.unsafe_get(at)
        if byte >= 0x30:
            value = value * 10 + Int(byte - 0x30)
    return -value if negative else value


def withoutexponent(mut into: List[UInt8], digits: List[UInt8], point: Int):
    if point <= 0:
        into.append(0x30)
        into.append(0x2E)
        for _ in range(-point):
            into.append(0x30)
    for i in range(len(digits)):
        if i == point and point > 0:
            into.append(0x2E)
        into.append(digits.unsafe_get(i))
    for _ in range(len(digits), point):
        into.append(0x30)


def withexponent(mut into: List[UInt8], digits: List[UInt8], exponent: Int):
    into.append(digits.unsafe_get(0))
    if len(digits) > 1:
        into.append(0x2E)
        for i in range(1, len(digits)):
            into.append(digits.unsafe_get(i))
    into.append(0x65)
    into.append(UInt8(0x2D) if exponent < 0 else 0x2B)
    var size = abs(exponent)
    if size >= 100:
        into.append(UInt8(0x30 + size // 100))
    if size >= 10:
        into.append(UInt8(0x30 + size // 10 % 10))
    into.append(UInt8(0x30 + size % 10))


@always_inline
def isdigit(byte: UInt8) -> Bool:
    return byte >= 0x30 and byte <= 0x39


def digitsfrom(text: String, start: Int) -> Int:
    """The end of the digits that begin there."""
    var bytes = text.as_bytes()
    var at = start
    while at < len(bytes) and isdigit(bytes.unsafe_get(at)):
        at += 1
    return at


def signedfrom(text: String, start: Int) -> Int:
    """The place behind a sign, if there is one."""
    var bytes = text.as_bytes()
    var signed = start < len(bytes) and (bytes.unsafe_get(start) == 0x2D or bytes.unsafe_get(start) == 0x2B)
    return start + 1 if signed else start


def parsenumber[D: DType](text: String) -> Optional[Scalar[D]]:
    """The whole text as a number, or `None`: a sign, digits, for a float a fraction and an exponent. Also `None` if it does not fit."""
    comptime if D.is_floating_point():
        return parsefloat[D](text)
    else:
        return parsewhole[D](text)


def parsewhole[D: DType](text: String) -> Optional[Scalar[D]]:
    var bytes = text.as_bytes()
    var start = signedfrom(text, 0)
    if start == len(bytes) or digitsfrom(text, start) != len(bytes):
        return None
    var negative = bytes.unsafe_get(0) == 0x2D
    # The largest size with this sign.
    var limit = UInt64(Scalar[D].max)
    if negative:
        limit = limit + 1 if D.is_signed() else 0
    var size: UInt64 = 0
    for at in range(start, len(bytes)):
        var digit = UInt64(bytes.unsafe_get(at) - 0x30)
        if size > (limit - min(digit, limit)) // 10 or digit > limit:
            return None
        size = size * 10 + digit
    return Scalar[D](0 - size if negative else size)


def parsefloat[D: DType](text: String) -> Optional[Scalar[D]]:
    var bytes = text.as_bytes()
    var start = signedfrom(text, 0)
    var at = digitsfrom(text, start)
    if at == start:
        return None
    if at < len(bytes) and bytes.unsafe_get(at) == 0x2E:
        var fraction = digitsfrom(text, at + 1)
        if fraction == at + 1:
            return None
        at = fraction
    if at < len(bytes) and (bytes.unsafe_get(at) | 0x20) == 0x65:
        var first = signedfrom(text, at + 1)
        var exponent = digitsfrom(text, first)
        if exponent == first:
            return None
        at = exponent
    if at != len(bytes):
        return None
    try:
        var value = Scalar[D](atof(text))
        return value if isfinite(value) else Optional[Scalar[D]](None)
    except:
        return None
