# Texts that are made from parts.

from std.memory import unsafe_memcpy


comptime Bytes = Pointer[UInt8, MutUnsafeAnyOrigin]


trait Piece:
    """Something that knows how many bytes its text has, and can write them."""

    def size(self) -> Int:
        ...

    def write(self, to: Bytes):
        ...


struct TextPiece[O: ImmOrigin](Piece):
    var text: StringSpan[Self.O]

    @always_inline
    def __init__(out self, text: StringSpan[Self.O]):
        self.text = text

    @always_inline
    def size(self) -> Int:
        return self.text.byte_length()

    @always_inline
    def write(self, to: Bytes):
        unsafe_memcpy(dest=to, src=self.text.unsafe_ptr(), count=self.text.byte_length())


struct DigitsPiece(Piece):
    """An integer. The digits are found from the last one, so their number has to be known first."""

    var magnitude: UInt64
    var negative: Bool
    var digits: Int

    @always_inline
    def __init__(out self, magnitude: UInt64, negative: Bool):
        self.magnitude = magnitude
        self.negative = negative
        self.digits = 1
        var rest = magnitude
        while rest >= 10:
            rest //= 10
            self.digits += 1

    @always_inline
    def size(self) -> Int:
        return self.digits + (1 if self.negative else 0)

    @always_inline
    def write(self, to: Bytes):
        var at = self.size()
        var rest = self.magnitude
        while True:
            at -= 1
            to.unsafe_offset(at)[] = UInt8(48 + rest % 10)
            rest //= 10
            if rest == 0:
                break
        if self.negative:
            to[] = 45


@always_inline
def piece[O: ImmOrigin](text: StringSpan[O]) -> TextPiece[O]:
    return TextPiece(text)


@always_inline
def digits[D: DType](value: Scalar[D]) -> DigitsPiece:
    var bits = value.cast[DType.uint64]()
    return DigitsPiece(0 - bits, True) if value < 0 else DigitsPiece(bits, False)


@always_inline
def truth(value: Bool) -> TextPiece[StaticConstantOrigin]:
    return TextPiece(StaticString("true") if value else StaticString("false"))


def join[*Parts: Piece](*parts: *Parts) -> String:
    """One block of the exact size, which every part writes into."""
    var total = 0
    comptime for i in range(parts.__len__()):
        total += parts[i].size()
    var text = String(unsafe_uninit_length=total)
    var to = text.unsafe_ptr_mut().unsafe_origin_cast[MutUnsafeAnyOrigin]()
    comptime for i in range(parts.__len__()):
        parts[i].write(to)
        to = to.unsafe_offset(parts[i].size())
    return text^
