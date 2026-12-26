# Arrays and lists as slices, and the parts of a slice.

from .fault import Failure, bounds, wrongorder
from .place import Around, Change, Read


@always_inline
def viewlist[T: Movable](ref list: List[T]) -> Span[T, Around[origin_of(list).mut]]:
    """All elements of a list."""
    return Span(list).unsafe_origin_cast[Around[origin_of(list).mut]]()


@always_inline
def viewarray[T: Movable, count: Int](ref array: Array[T, count]) -> Span[T, Around[origin_of(array).mut]]:
    """All elements of an array."""
    return Span(array).unsafe_origin_cast[Around[origin_of(array).mut]]()


@always_inline
def readview[T: AnyType](view: Span[T, Change]) -> Span[T, Read]:
    """From a slice for change to one for reading."""
    return Span[T, Read](unsafe_ptr=view.unsafe_ptr().unsafe_mut_cast[False]().unsafe_origin_cast[Read](), length=len(view))


@always_inline
def checkindex(at: UInt32, count: UInt32, place: StaticString) raises Failure:
    if at >= count:
        raise bounds(place)


struct PartBounds(ImplicitlyCopyable):
    var start: UInt32
    var end: UInt32
    var failed: Bool

    @always_inline
    def __init__(out self, start: UInt32, end: UInt32, count: UInt32):
        self.failed = start > end or end > count
        self.start = 0 if self.failed else start
        self.end = 0 if self.failed else end


@always_inline
def partbounds(start: UInt32, end: UInt32, count: UInt32) -> PartBounds:
    return PartBounds(start, end, count)


@always_inline
def safepart[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], limits: PartBounds) -> Span[T, O]:
    return view.unsafe_subspan(offset=Int(limits.start), length=Int(limits.end - limits.start))


@always_inline
def partof[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, end: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    var limits = partbounds(start, end, UInt32(len(view)))
    if limits.failed:
        if start > end:
            raise wrongorder(place)
        raise bounds(place)
    return safepart(view, limits)


@always_inline
def partfrom[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    var count = UInt32(len(view))
    var limits = partbounds(start, count, count)
    if limits.failed:
        raise bounds(place)
    return safepart(view, limits)


@always_inline
def splitcheck(at: UInt32, count: UInt32, place: StaticString) raises Failure:
    if partbounds(at, count, count).failed:
        raise bounds(place)


@always_inline
def firstpart[T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]](view: Span[T, O], at: UInt32) -> Span[T, O]:
    return view.unsafe_subspan(offset=0, length=Int(at))


@always_inline
def secondpart[T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]](view: Span[T, O], at: UInt32) -> Span[T, O]:
    return view.unsafe_subspan(offset=Int(at), length=len(view) - Int(at))


def exchangeat[T: Movable](view: Span[T, Change], first: UInt32, second: UInt32, place: StaticString) raises Failure:
    if Int(first) >= len(view) or Int(second) >= len(view):
        raise bounds(place)
    if first != second:
        view.unsafe_swap_elements(Int(first), Int(second))
