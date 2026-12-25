# Arithmetic whose result or failure differs from the operators of Mojo. Without a failure, `+ - *` and the operators on bits
# need nothing from here: they wrap in Mojo as well.

from std.ffi import external_call
from std.math import trunc
from std.sys.info import bit_width_of
from std.utils.numerics import inf, nan

from .fault import Failure, conversion, divisor, overflow, shiftrange

comptime nan32: Float32 = nan[DType.float32]()
comptime nan64: Float64 = nan[DType.float64]()
comptime infinity32: Float32 = inf[DType.float32]()
comptime infinity64: Float64 = inf[DType.float64]()


@always_inline
def magnitude[D: DType](value: Scalar[D]) -> Scalar[unsigned[D]()]:
    """The distance from zero. The smallest number has one too, because the type of the result has no sign."""
    var bits = value.cast[unsigned[D]()]()
    return 0 - bits if value < 0 else bits


def unsigned[D: DType]() -> DType:
    if D == DType.int8:
        return DType.uint8
    if D == DType.int16:
        return DType.uint16
    if D == DType.int32:
        return DType.uint32
    if D == DType.int64:
        return DType.uint64
    return D


@always_inline
def quotient[D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    """Rounds toward zero. The divisor is not zero. The smallest number divided by -1 is itself."""
    comptime if D.is_unsigned():
        return left // right
    else:
        var whole = (magnitude(left) // magnitude(right)).cast[D]()
        return 0 - whole if (left < 0) != (right < 0) else whole


@always_inline
def remainder[D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    """Has the sign of the left operand. The divisor is not zero."""
    comptime if D.is_unsigned():
        return left % right
    else:
        var rest = (magnitude(left) % magnitude(right)).cast[D]()
        return 0 - rest if left < 0 else rest


@always_inline
def divide[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    if right == 0:
        raise divisor(place)
    return quotient(left, right)


@always_inline
def modulo[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    if right == 0:
        raise divisor(place)
    return remainder(left, right)


@always_inline
def remainder32(left: Float32, right: Float32) -> Float32:
    return external_call["fmodf", Float32](left, right)


@always_inline
def remainder64(left: Float64, right: Float64) -> Float64:
    return external_call["fmod", Float64](left, right)


# With `checked(...)`: the exact result, or a failure.


@always_inline
def plus[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    var sum = left + right
    comptime if D.is_unsigned():
        if sum < left:
            raise overflow(place)
    else:
        if ((left ^ sum) & (right ^ sum)) < 0:
            raise overflow(place)
    return sum


@always_inline
def minus[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    var difference = left - right
    comptime if D.is_unsigned():
        if left < right:
            raise overflow(place)
    else:
        if ((left ^ right) & (left ^ difference)) < 0:
            raise overflow(place)
    return difference


@always_inline
def times[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    comptime Wide = DType.uint128 if D.is_unsigned() else DType.int128 if D == DType.int64 else DType.int64
    var product = left.cast[Wide]() * right.cast[Wide]()
    var result = product.cast[D]()
    if result.cast[Wide]() != product:
        raise overflow(place)
    return result


def power[D: DType](base: Scalar[D], exponent: UInt32) -> Scalar[D]:
    """Wraps. There are at most two products for each bit of the exponent."""
    var result = Scalar[D](1)
    var factor = base
    var rest = exponent
    while rest != 0:
        if rest & 1 != 0:
            result *= factor
        rest >>= 1
        factor *= factor
    return result


def powerchecked[D: DType](base: Scalar[D], exponent: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    var result = Scalar[D](1)
    var factor = base
    var rest = exponent
    while rest != 0:
        if rest & 1 != 0:
            result = times(result, factor, place)
        rest >>= 1
        # A square that is still needed is not bigger than the result.
        if rest != 0:
            factor = times(factor, factor, place)
    return result


@always_inline
def negative[D: DType](value: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    return minus(Scalar[D](0), value, place)


@always_inline
def dividechecked[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    if right == 0:
        raise divisor(place)
    comptime if not D.is_unsigned():
        if right == -1 and left == Scalar[D].min:
            raise overflow(place)
    return quotient(left, right)


# The count of a shift is always a uint32.


@always_inline
def left[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    if count >= UInt32(bit_width_of[D]()):
        raise shiftrange(place)
    return value << count.cast[D]()


@always_inline
def right[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    if count >= UInt32(bit_width_of[D]()):
        raise shiftrange(place)
    return value >> count.cast[D]()


@always_inline
def leftchecked[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    var result = left(value, count, place)
    if result >> count.cast[D]() != value:
        raise overflow(place)
    return result


# Conversions. Those that always have a result are `Int32(x)` and the like in the output.


@always_inline
def narrow[To: DType, From: DType](value: Scalar[From], place: StaticString) raises Failure -> Scalar[To]:
    var result = value.cast[To]()
    if result.cast[From]() != value or (result < 0) != (value < 0):
        raise overflow(place)
    return result


@always_inline
def whole[To: DType, From: DType](value: Scalar[From], place: StaticString) raises Failure -> Scalar[To]:
    """The integer without the fraction. NaN fails both comparisons."""
    comptime half = Scalar[From](UInt64(1) << UInt64(bit_width_of[To]() - 1))
    comptime above = half * 2 if To.is_unsigned() else half
    comptime below = Scalar[From](0) if To.is_unsigned() else -half
    var result = trunc(value)
    if not (result >= below and result < above):
        raise conversion(place)
    return result.cast[To]()
