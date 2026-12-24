# What a list needs beside the functions of Mojo.

from .fault import Failure, bounds
from .place import Planned, forget, takefrom


@always_inline
def poplast[T: Movable](mut list: List[T]) -> Optional[T]:
    if len(list) == 0:
        return None
    return list.pop()


def removeat[T: Movable](mut list: List[T], at: UInt32, place: StaticString) raises Failure -> T:
    if Int(at) >= len(list):
        raise bounds(place)
    return list.pop(Int(at))


def clearplanned[T: Planned](mut list: List[T]) raises T.Error:
    """From the last element to the first. The memory stays."""
    shrinkplanned(list, 0)


def shrinkplanned[T: Planned](mut list: List[T], count: Int) raises T.Error:
    var pending: Optional[T.Error] = None
    while len(list) > count:
        var last = list.pop()
        try:
            last^.release()
        except error:
            pending = error^
    if pending:
        raise pending.unsafe_take()


def resizelist[T: Copyable & Deinitable](mut list: List[T], count: UInt32, value: T):
    if Int(count) <= len(list):
        list.shrink(Int(count))
    else:
        list.resize(Int(count), value)


def resizeplanned[T: Planned & Copyable](mut list: List[T], count: UInt32, value: T) raises T.Error:
    if Int(count) <= len(list):
        shrinkplanned(list, Int(count))
        return
    list.reserve(Int(count))
    while len(list) < Int(count):
        list.append(value.copy())


# Taking a list apart. `takeelement` leaves its place empty, so the list has to go to `tailof` or `spentlist` in the end.


@always_inline
def takeelement[T: Movable](mut list: List[T], at: UInt32) -> Optional[T]:
    if Int(at) >= len(list):
        return None
    return takefrom(list.unsafe_get(Int(at)))


def skippedof[T: Movable](mut list: List[T], gaps: List[UInt32]) -> List[T]:
    """The elements that a pattern leaves out, in their order."""
    var skipped = List[T](capacity=len(gaps))
    for at in gaps:
        if Int(at) < len(list):
            skipped.append(takefrom(list.unsafe_get(Int(at))))
    return skipped^


def tailof[T: Movable](var list: List[T], width: UInt32) -> List[T]:
    """The elements from `width` on. The places before are empty."""
    var count = len(list) - Int(width)
    var tail = List[T](capacity=max(count, 0))
    for i in range(Int(width), len(list)):
        tail.append(takefrom(list.unsafe_get(i)))
    spentlist(list^)
    return tail^


@always_inline
def spentlist[T: Movable](var list: List[T]):
    """Frees the block of a list whose places are all empty."""
    list^.deinit_with(forget[T])
