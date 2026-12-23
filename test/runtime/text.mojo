# Integers as text against Mojo's own, at every change of the number of digits, and texts that are joined from parts.
from std.sys import exit
from tsonic_runtime.text import digits, join, piece, truth

struct Report:
    var checks: Int
    var wrong: Int
    def __init__(out self): self.checks = 0; self.wrong = 0
    def same(mut self, found: String, expected: String):
        self.checks += 1
        if found == expected and found.byte_length() == expected.byte_length(): return
        self.wrong += 1
        if self.wrong < 40: print("wrong:", found, "for", expected)

def check[D: DType](mut r: Report):
    for value in [Scalar[D].min, Scalar[D].min + 1, Scalar[D].max, Scalar[D].max - 1, 0, 1, 7]: r.same(join(digits(value)), String(value))
    var power = Scalar[D](1)
    while power <= Scalar[D].max / 10:
        power *= 10
        for value in [power - 1, power, power + 1, 0 - power, 1 - power, 0 - power - 1]: r.same(join(digits(value)), String(value))

def main():
    var r = Report()
    check[DType.int8](r); check[DType.int16](r); check[DType.int32](r); check[DType.int64](r)
    check[DType.uint8](r); check[DType.uint16](r); check[DType.uint32](r); check[DType.uint64](r)
    var empty = String("")
    var wide = String("ä€𝄞")
    var long = String("0123456789abcdef") * 1000
    r.same(join(piece(empty)), "")
    r.same(join(piece(empty), piece(empty)), "")
    r.same(join(piece(wide), piece("|"), piece(empty), piece(wide)), "ä€𝄞|ä€𝄞")
    r.same(join(piece(long), digits(Int32(-12)), piece(long)), long + "-12" + long)
    r.same(join(truth(True), piece(" "), truth(False)), "true false")
    # A part of a text that was made for the call only.
    r.same(join(piece(join(piece(wide), digits(UInt8(5)))), piece(String("x") * 100)), "ä€𝄞5" + String("x") * 100)
    # A result can be the part of the next one.
    var text = String("")
    var expected = String("")
    for i in range(300):
        var next = join(piece(text), digits(Int32(i)), piece(","))
        text = next^
        expected += String(i) + ","
    r.same(text, expected)
    print(r.checks, "checks,", r.wrong, "wrong")
    if r.wrong > 0: exit(1)
