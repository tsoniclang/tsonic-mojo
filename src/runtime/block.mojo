# Blocks with one owner, and the release of types that can contain themselves.

from std.memory.alloc import unsafe_alloc

from .fault import Failure

comptime Address = Pointer[NoneType, MutUntrackedOrigin]


def makeblock[T: Movable](var value: T) -> Pointer[T, MutUntrackedOrigin]:
    var at = unsafe_alloc[T](1)
    at.unsafe_write(value^)
    return at.unsafe_origin_cast[MutUntrackedOrigin]()


@always_inline
def freeblock[T: AnyType](at: Pointer[T, MutUntrackedOrigin]):
    """The value is taken out already."""
    at.unsafe_free()


struct Box[T: Movable](Movable, not Deinitable else "a defect of the compiler: a box that is not released"):
    """The pointer of a field that leads back to its own class. Null for an absent value."""

    var block: Optional[Pointer[Self.T, MutUntrackedOrigin]]

    def __init__(out self, var value: Self.T):
        self.block = makeblock(value^)

    @always_inline
    def __init__(out self, value: NoneType):
        self.block = None

    @always_inline
    def there(self) -> Bool:
        return self.block is not None

    @always_inline
    def at(ref self) -> ref[self] Self.T:
        return self.block.unsafe_value().unsafe_mut_cast[origin_of(self).mut]().unsafe_origin_cast[origin_of(self)]()[]

    @always_inline
    def address(self) -> Address:
        return self.block.unsafe_value().unsafe_bitcast[NoneType]()

    def take(deinit self) -> Self.T:
        """The value. Its block is freed."""
        var at = self.block.unsafe_value()
        var value = at.unsafe_take_pointee()
        freeblock(at)
        return value^

    @always_inline
    def forget(deinit self):
        """The box is empty, or its block belongs to an entry of `Releases` now."""
        pass


comptime ReleaseStep = def(Address, UInt32, mut Releases) raises Failure thin -> None


struct ReleaseEntry(ImplicitlyCopyable, Movable):
    var at: Address
    var part: UInt32
    var step: ReleaseStep

    def __init__(out self, at: Address, part: UInt32, step: ReleaseStep):
        self.at = at
        self.part = part
        self.step = step


struct Releases(Movable):
    """What is still to be released of a structure of any depth. The last entry comes first."""

    var entries: List[ReleaseEntry]

    def __init__(out self):
        self.entries = []

    @always_inline
    def add(mut self, at: Address, part: UInt32, step: ReleaseStep):
        """`part` says with which part of the object at this address the step goes on."""
        self.entries.append(ReleaseEntry(at, part, step))

    def run(mut self) raises Failure:
        """Until nothing is left. The last error goes on."""
        var pending: Optional[Failure] = None
        while len(self.entries) > 0:
            var entry = self.entries.pop()
            try:
                entry.step(entry.at, entry.part, self)
            except failure:
                pending = failure^
        if pending:
            raise pending.unsafe_take()
