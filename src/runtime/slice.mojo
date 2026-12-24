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


@always_inline
def partof[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, end: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    if start > end:
        raise wrongorder(place)
    if Int(end) > len(view):
        raise bounds(place)
    return view.unsafe_subspan(offset=Int(start), length=Int(end - start))


@always_inline
def partfrom[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    if Int(start) > len(view):
        raise bounds(place)
    return view.unsafe_subspan(offset=Int(start), length=len(view) - Int(start))


@always_inline
def splitcheck(at: UInt32, count: UInt32, place: StaticString) raises Failure:
    if at > count:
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
