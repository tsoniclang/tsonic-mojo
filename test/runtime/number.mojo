# Every pair of a set of values with the limits of each type, against exact arithmetic in 128 bits.
from std.sys import exit
from std.math import copysign, isnan
from std.sys.info import bit_width_of
from std.utils.numerics import inf, nan
from tsonic_runtime.failure import Failure
from tsonic_runtime.number import (divide, dividechecked, left, leftchecked, minus, modulo, narrow, negative, plus, quotient, remainder,
    remainder32, remainder64, right, times, whole, infinity32, infinity64, nan64)

struct Report:
    var checks: Int
    var wrong: Int
    def __init__(out self): self.checks = 0; self.wrong = 0
    def expect(mut self, name: StaticString, ok: Bool):
        self.checks += 1
        if ok: return
        self.wrong += 1
        if self.wrong < 40: print("wrong:", name)

def exact[D: DType](value: Scalar[D]) -> Int128: return value.cast[DType.int128]()

def values[D: DType]() -> List[Scalar[D]]:
    var low = Scalar[D].min
    var high = Scalar[D].max
    var half = high >> 1
    return [low, low + 1, low + 2, 0, 1, 2, 3, 7, 10, 100, half - 1, half, half + 1, high - 7, high - 1, high, Scalar[D](0) - 1, Scalar[D](0) - 10]

def inside[D: DType](value: Int128) -> Bool: return exact(Scalar[D].min) <= value <= exact(Scalar[D].max)

# The exact result or a failure of this text.
def same[D: DType](mut r: Report, name: StaticString, made: Scalar[D], fault: String, wanted: Int128, fits: Bool, text: String):
    if fits: r.expect(name, fault == "" and exact(made) == wanted)
    else: r.expect(name, fault == text)

def toward(a: Int128, b: Int128) -> Int128:
    var q = abs(a) // abs(b)
    return -q if (a < 0) != (b < 0) else q

def pairs[D: DType](mut r: Report):
    comptime bits = bit_width_of[D]()
    for a in values[D]():
        var x = exact(a)
        var made: Scalar[D] = 0
        var fault = String("")
        try: made = negative(a, "p")
        except e: fault = e.text
        same(r, "negative", made, fault, -x, inside[D](-x), "The result does not fit the type")
        for b in values[D]():
            var y = exact(b)
            made = 0; fault = ""
            try: made = plus(a, b, "p")
            except e: fault = e.text
            same(r, "plus", made, fault, x + y, inside[D](x + y), "The result does not fit the type")
            made = 0; fault = ""
            try: made = minus(a, b, "p")
            except e: fault = e.text
            same(r, "minus", made, fault, x - y, inside[D](x - y), "The result does not fit the type")
            made = 0; fault = ""
            # The product of two uint64 can need all 128 bits, so it is tested by division.
            var fits = inside[D](x * y) if bits < 64 or not D.is_unsigned() else y == 0 or a <= Scalar[D].max // b
            try: made = times(a, b, "p")
            except e: fault = e.text
            same(r, "times", made, fault, x * y, fits, "The result does not fit the type")
            made = 0; fault = ""
            try: made = divide(a, b, "p")
            except e: fault = e.text
            if b == 0: r.expect("divide by zero", fault == "Division by zero")
            else:
                var q = toward(x, y)
                r.expect("divide", fault == "" and made == q.cast[D]() and made == quotient(a, b))
                r.expect("remainder", exact(remainder(a, b)) == x - q * y)
            made = 0; fault = ""
            try: made = modulo(a, b, "p")
            except e: fault = e.text
            r.expect("modulo", fault == "Division by zero" if b == 0 else exact(made) == x - toward(x, y) * y)
            made = 0; fault = ""
            try: made = dividechecked(a, b, "p")
            except e: fault = e.text
            if b == 0: r.expect("checked divide by zero", fault == "Division by zero")
            else: same(r, "checked divide", made, fault, toward(x, y), inside[D](toward(x, y)), "The result does not fit the type")
        for count in range(bits + 3):
            made = 0; fault = ""
            try: made = left(a, UInt32(count), "p")
            except e: fault = e.text
            var moved = (a.cast[DType.uint128]() << UInt128(count)).cast[D]()
            r.expect("left", fault == "The shift count is out of range" if count >= bits else fault == "" and made == moved)
            made = 0; fault = ""
            try: made = leftchecked(a, UInt32(count), "p")
            except e: fault = e.text
            if count >= bits: r.expect("checked left", fault == "The shift count is out of range")
            else: same(r, "checked left", made, fault, x * (Int128(1) << Int128(count)), inside[D](x * (Int128(1) << Int128(count))) if x >= 0 or count < 64 else False, "The result does not fit the type")
            made = 0; fault = ""
            try: made = right(a, UInt32(count), "p")
            except e: fault = e.text
            r.expect("right", fault == "The shift count is out of range" if count >= bits else exact(made) == x >> Int128(count))

def narrowed[To: DType, From: DType](mut r: Report):
    for a in values[From]():
        var made: Scalar[To] = 0
        var fault = String("")
        try: made = narrow[To](a, "p")
        except e: fault = e.text
        same(r, "narrow", made, fault, exact(a), inside[To](exact(a)), "The result does not fit the type")

def cut[To: DType, From: DType](mut r: Report):
    var power = Scalar[From](UInt64(1) << UInt64(bit_width_of[To]() - 1))
    var above = power * 2 if To.is_unsigned() else power
    var below = Scalar[From](0) if To.is_unsigned() else -power
    for x in [Scalar[From](0), -0.0, 0.5, -0.5, 0.99, -0.99, 1.5, -1.5, 127.9, above, above * 2, -above * 2, below, below - 0.5, above - 0.5, nan[From](), inf[From](), -inf[From]()]:
        var made: Scalar[To] = 0
        var fault = String("")
        try: made = whole[To](x, "p")
        except e: fault = e.text
        var t = x
        if x == x and abs(x) < 1e30: t = x.cast[DType.int128]().cast[From]()
        if not (t >= below and t < above): r.expect("whole fails", fault == "The value does not fit the type")
        else: r.expect("whole", fault == "" and exact(made) == x.cast[DType.int128]())

def all[D: DType](mut r: Report):
    pairs[D](r)
    narrowed[DType.int8, D](r); narrowed[DType.int16, D](r); narrowed[DType.int32, D](r); narrowed[DType.int64, D](r)
    narrowed[DType.uint8, D](r); narrowed[DType.uint16, D](r); narrowed[DType.uint32, D](r); narrowed[DType.uint64, D](r)
    cut[D, DType.float32](r); cut[D, DType.float64](r)

# The nearest float, and the even one of two that are equally near.
def rounded[F: DType](mut r: Report, value: Int64):
    var made = value.cast[F]()
    var error = abs(made.cast[DType.int128]() - Int128(value))
    var bits = 24 if F == DType.float32 else 53
    var unit: Int128 = 1
    while abs(Int128(value)) >= unit << Int128(bits): unit *= 2
    r.expect("round", error * 2 < unit or (error * 2 == unit and ((made.cast[DType.int128]() // unit) & 1) == 0) or error == 0)

def main():
    var r = Report()
    all[DType.int8](r); all[DType.int16](r); all[DType.int32](r); all[DType.int64](r)
    all[DType.uint8](r); all[DType.uint16](r); all[DType.uint32](r); all[DType.uint64](r)
    r.expect("float remainder", remainder64(5.5, -2.0) == 1.5 and remainder64(-5.5, 2.0) == -1.5 and remainder32(5.5, -2.0) == 1.5)
    r.expect("remainder by zero", isnan(remainder64(1, 0)) and isnan(remainder64(infinity64, 2)) and remainder64(3, infinity64) == 3)
    r.expect("remainder keeps the sign of zero", copysign(Float64(1), remainder64(-4, 2)) == -1 and nan64 != nan64)
    var seed: UInt64 = 88172645463325252
    for i in range(200000):
        seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17
        var value = seed.cast[DType.int64]() >> Int64(i % 60)
        rounded[DType.float32](r, value); rounded[DType.float64](r, value)
    rounded[DType.float32](r, 9007199791611905); rounded[DType.float32](r, 16777217); rounded[DType.float32](r, 16777219)
    print("number:", r.checks, "checks,", r.wrong, "wrong")
    if r.wrong != 0: exit(1)
