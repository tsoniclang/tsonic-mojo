# Parts of arrays, lists and slices.

from .fault import Failure, bounds
from .place import Change


@always_inline
def partof[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, end: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    if start > end or Int(end) > len(view):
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
def splitcheck(count: Int, at: UInt32, place: StaticString) raises Failure:
    if Int(at) > count:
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
