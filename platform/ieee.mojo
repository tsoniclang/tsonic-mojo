# The bits of a float.
from std.memory import bitcast


def doubleBits(value: Float64) -> UInt64:
    return bitcast[DType.uint64](value)


def singleBits(value: Float64) -> UInt32:
    return bitcast[DType.uint32](Float32(value))


def doubleFrom(bits: UInt64) -> Float64:
    return bitcast[DType.float64](bits)


def singleFrom(bits: UInt32) -> Float64:
    return Float64(bitcast[DType.float32](bits))
