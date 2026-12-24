# Blocks with one owner, and releases of any depth.

from std.memory.alloc import unsafe_alloc

from .fault import Failure
from .place import Around, Read, forget, lend, takefrom

comptime Address = Pointer[NoneType, MutUntrackedOrigin]


@always_inline
def address[T: AnyType](ref place: T) -> Address:
    """Where a value is, for a step of a release."""
    return Pointer(to=place).unsafe_mut_cast[True]().unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()


@always_inline
def placeat[T: AnyType](at: Address) -> ref[Around[True]] T:
    """The value at this address."""
    return at.unsafe_bitcast[T]().unsafe_origin_cast[Around[True]]()[]


def makeblock[T: Movable](var value: T) -> Pointer[T, MutUntrackedOrigin]:
    var at = unsafe_alloc[T](1)
    at.unsafe_write(value^)
    return at.unsafe_origin_cast[MutUntrackedOrigin]()


@always_inline
def freeblock[T: AnyType](at: Pointer[T, MutUntrackedOrigin]):
    """The value is taken out already."""
    at.unsafe_free()


struct Box[T: Movable](Movable, not Deinitable else "a defect of the compiler: a box that is not released"):
    """An arm of a union that contains the union again, in a block of its own."""

    var block: Pointer[Self.T, MutUntrackedOrigin]

    def __init__(out self, var value: Self.T):
        self.block = makeblock(value^)

    @always_inline
    def at(ref self) -> ref[Around[origin_of(self).mut]] Self.T:
        return self.block.unsafe_mut_cast[origin_of(self).mut]().unsafe_origin_cast[Around[origin_of(self).mut]]()[]

    def take(deinit self) -> Self.T:
        """The value. Its block is freed."""
        var value = self.block.unsafe_take_pointee()
        freeblock(self.block)
        return value^


@always_inline
def lendmaybebox[T: Movable](ref place: Optional[Box[T]]) -> Optional[Pointer[T, Read]]:
    """The loan of `T | null` whose value is in a block."""
    if place is None:
        return None
    return lend(place.unsafe_value().at())


struct ReleaseEntry(ImplicitlyCopyable, Movable):
    var at: Address
    # Which generated step goes on, or 0 for a block that is freed. The address of a function would be refused by Mojo 1.3.0.
    var step: UInt32
    # With which part of the value.
    var part: UInt32

    def __init__(out self, at: Address, step: UInt32, part: UInt32):
        self.at = at
        self.step = step
        self.part = part


struct Releases(Movable):
    """What is still to be released of a structure of any depth. The last entry comes first."""

    var entries: List[ReleaseEntry]
    # What runs now.
    var at: Address
    var step: UInt32
    var part: UInt32
    var pending: Optional[Failure]

    def __init__(out self, at: Address, step: UInt32):
        self.entries = [ReleaseEntry(at, step, 0)]
        self.at = at
        self.step = step
        self.part = 0
        self.pending = None

    @always_inline
    def into(mut self, at: Address, step: UInt32):
        """The value at this address is released next."""
        self.entries.append(ReleaseEntry(at, step, 0))

    @always_inline
    def again(mut self, part: UInt32):
        """The value that is released now goes on with this part when what is added after this is released."""
        self.entries.append(ReleaseEntry(self.at, self.step, part))

    def next(mut self) -> Bool:
        """Whether something is left. If so, `step` says which generated function goes on with it."""
        while len(self.entries) > 0:
            var entry = self.entries.pop()
            if entry.step == 0:
                freeblock(entry.at)
                continue
            self.at = entry.at
            self.step = entry.step
            self.part = entry.part
            return True
        return False

    def fail(mut self, var failure: Failure):
        """The rest is released all the same. The last error goes on."""
        self.pending = failure^

    def finish(mut self) raises Failure:
        if self.pending is not None:
            raise self.pending.unsafe_take()


@always_inline
def stepbox[T: Movable](ref box: Box[T], mut releases: Releases, step: UInt32):
    """The value in the block, then the block."""
    releases.into(box.block.unsafe_bitcast[NoneType](), 0)
    releases.into(address(box.block[]), step)


@always_inline
def stepmaybe[T: Movable](ref place: Optional[T], mut releases: Releases, step: UInt32):
    if place is not None:
        releases.into(address(place.unsafe_value()), step)


@always_inline
def stepmaybebox[T: Movable](ref place: Optional[Box[T]], mut releases: Releases, step: UInt32):
    if place is not None:
        stepbox(place.unsafe_value(), releases, step)


def steplist[T: Movable](ref list: List[T], mut releases: Releases, step: UInt32):
    """The last element first. The part is one more than the number of elements that are left."""
    var left = UInt32(len(list)) if releases.part == 0 else releases.part - 1
    if left == 0:
        takefrom(list).deinit_with(forget[T])
        return
    releases.again(left)
    releases.into(address(list.unsafe_get(Int(left - 1))), step)


def steparray[T: Movable, count: Int](ref array: Array[T, count], mut releases: Releases, step: UInt32):
    for i in range(count):
        releases.into(address(array.unsafe_get(i)), step)
