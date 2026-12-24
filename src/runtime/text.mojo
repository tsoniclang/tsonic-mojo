# Texts that are made from parts.
# Structure only: `trimtext`, `uppertext`, `lowertext`, `replacefirst`, `replaceevery` and `textfrombytes` are stubs.
# Owns: joining texts and the operations of a text that give a text, a number or a truth value.
# Not here: positions (`position`), floats (`number_text`), the tables (`unicode`).
# Design: LLD 02 section 7. Follow src/runtime/text.mjs of tsonic-js for the results. Different in Mojo: a text is UTF-8 and always valid.
# Steps: 1. `replacefirst`, `replaceevery`: count, one buffer, copy; 2. `textfrombytes`: `None` for bytes that are no UTF-8; 3. `trimtext` with `whitespace`;
# 4. `uppertext`, `lowertext` with the rule for the final sigma.
# Proved by: text/*, test/runtime/text.mojo.

from std.memory import unsafe_memcpy

from .fault import Failure, emptyseparator, missing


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
def truth(value: Bool) -> TextPiece[ImmStaticOrigin]:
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


# Operations on whole texts. The unit is the byte of UTF-8, whose order is that of the characters.


def jointexts(texts: Span[String, ImmUnsafeAnyOrigin], between: String) -> String:
    var size = 0
    for i in range(len(texts)):
        size += texts.unsafe_get(i).byte_length() + (between.byte_length() if i > 0 else 0)
    var result = String(capacity_bytes=size)
    for i in range(len(texts)):
        if i > 0:
            result += between
        result += texts.unsafe_get(i)
    return result^


def comparetexts(left: String, right: String) -> Int32:
    """-1, 0 or 1."""
    if left == right:
        return 0
    return -1 if left < right else 1


@always_inline
def containstext(text: String, part: String) -> Bool:
    return part in text


@always_inline
def startstext(text: String, part: String) -> Bool:
    return text.startswith(part)


@always_inline
def endstext(text: String, part: String) -> Bool:
    return text.endswith(part)


@always_inline
def countbytes(text: String) -> UInt32:
    return UInt32(text.byte_length())


def countcharacters(text: String) -> UInt32:
    """The bytes that begin a character."""
    var count: UInt32 = 0
    for byte in text.as_bytes():
        count += UInt32((byte & 0xC0) != 0x80)
    return count


def characterat(text: String, at: UInt32) -> UInt32:
    """The character whose first byte is there."""
    var bytes = text.as_bytes()
    var first = UInt32(bytes.unsafe_get(at))
    if first < 0x80:
        return first
    var second = UInt32(bytes.unsafe_get(at + 1)) & 0x3F
    if first < 0xE0:
        return (first & 0x1F) << 6 | second
    var third = UInt32(bytes.unsafe_get(at + 2)) & 0x3F
    if first < 0xF0:
        return (first & 0x0F) << 12 | second << 6 | third
    return (first & 0x07) << 18 | second << 12 | third << 6 | UInt32(bytes.unsafe_get(at + 3)) & 0x3F


@always_inline
def characterwidth(code: UInt32) -> UInt32:
    """Its number of bytes."""
    if code < 0x80:
        return 1
    if code < 0x800:
        return 2
    return 3 if code < 0x10000 else 4


def trimtext(text: String) -> String:
    """Without the white space of Unicode at both ends. It needs `whitespace` of `unicode`."""
    missing("trimtext")


def uppertext(text: String) -> String:
    """The full case conversion. It needs `uppercode` of `unicode`."""
    missing("uppertext")


def lowertext(text: String) -> String:
    """The same with `lowercode`, and the rule for the final sigma with `casedcode` and `ignorablecode`."""
    missing("lowertext")


def splittext(text: String, by: String, place: StaticString) raises Failure -> List[String]:
    if by.byte_length() == 0:
        raise emptyseparator(place)
    var parts = List[String]()
    for part in text.split(by):
        parts.append(String(part))
    return parts^


def replacefirst(text: String, part: String, other: String) -> String:
    missing("replacefirst")


def replaceevery(text: String, part: String, other: String) -> String:
    missing("replaceevery")


def textbytes(text: String) -> List[UInt8]:
    var data = List[UInt8](capacity=text.byte_length())
    data.extend(text.as_bytes())
    return data^


def textfrombytes(data: Span[UInt8, ImmUnsafeAnyOrigin]) -> Optional[String]:
    """`None` for bytes that are no UTF-8."""
    missing("textfrombytes")


def textfromcode(code: UInt32) -> Optional[String]:
    """`None` for a number that is no character."""
    if code > 0x10FFFF or (code >= 0xD800 and code < 0xE000):
        return None
    return chr(Int(code))
