# Numbers as text, in the form that a program has at run time.
from std.memory import bitcast
from tsonic_runtime.number_text import textof32, textof64


def concat(a: String, b: String) -> String:
    return String(a, b)


def decimal(value: UInt32) -> String:
    return String(value)


def binaryDigits(high: UInt32, low: UInt32, single: Bool) -> String:
    if single:
        return textof32(bitcast[DType.float32](low))
    return textof64(bitcast[DType.float64]((UInt64(high) << 32) | UInt64(low)))


def integerDigits(high: UInt32, low: UInt32, signed: Bool) -> String:
    var bits = (UInt64(high) << 32) | UInt64(low)
    if signed:
        return String(bitcast[DType.int64](bits))
    return String(bits)
