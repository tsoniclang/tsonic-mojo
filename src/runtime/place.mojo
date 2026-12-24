# Loans, places that Mojo does not follow, and types whose release is planned.

from std.memory import MaybeUninit

comptime Read = ImmUnsafeAnyOrigin
comptime Change = MutUnsafeAnyOrigin
# The wildcard for a place inside something. With an exact origin Mojo refuses to move the owner later while another loan lives.
comptime Around[mutable: Bool] = UnsafeAnyOrigin[mut=mutable]


@always_inline
def lend[T: AnyType](ref place: T) -> Pointer[T, Read]:
    """A loan for reading. The wildcard keeps the owner alive as long as the loan is used."""
    return Pointer(to=place).unsafe_mut_cast[False]().unsafe_origin_cast[Read]()


@always_inline
def lendmut[T: AnyType](ref place: T) -> Pointer[T, Change]:
    """A loan for change. The shared compiler has proved that nobody else has one of this place."""
    return Pointer(to=place).unsafe_mut_cast[True]().unsafe_origin_cast[Change]()


@always_inline
def lendstate[T: AnyType](ref place: T) -> Pointer[T, Change]:
    """Access for change behind a loan for reading: to an `Atomic`, and to the parts of a `Mutex`. For nothing else."""
    return Pointer(to=place).unsafe_mut_cast[True]().unsafe_origin_cast[Change]()


@always_inline
def weaken[T: AnyType](loan: Pointer[T, Change]) -> Pointer[T, Read]:
    """From a loan for change to one for reading."""
    return loan.unsafe_mut_cast[False]().unsafe_origin_cast[Read]()


@always_inline
def sameobject[T: AnyType](first: T, second: T) -> Bool:
    """Whether two loans are of one object."""
    return Pointer(to=first).unsafe_mut_cast[False]().unsafe_origin_cast[Read]() == Pointer(to=second).unsafe_mut_cast[False]().unsafe_origin_cast[Read]()


@always_inline
def lendmaybe[T: Movable](ref place: Optional[T]) -> Optional[Pointer[T, Read]]:
    """The loan of `T | null`: of what is inside, or `None`."""
    if place is None:
        return None
    return lend(place.unsafe_value())


@always_inline
def copymaybe[T: Copyable](loan: Optional[Pointer[T, Read]]) -> Optional[T]:
    """The value behind a loan of `T | null`."""
    if loan is None:
        return None
    return loan.unsafe_value()[].copy()


@always_inline
def placeas[S: AnyType, //, T: AnyType](ref place: S) -> ref[Around[origin_of(place).mut]] T:
    """The same object with the wildcards for its loans, as the functions of the program take it."""
    return Pointer(to=place).unsafe_bitcast[T]().unsafe_origin_cast[Around[origin_of(place).mut]]()[]


@always_inline
def takefrom[T: Movable](ref place: T) -> T:
    """Moves the value out. Mojo does not know that the place is empty now."""
    return Pointer(to=place).unsafe_mut_cast[True]().unsafe_origin_cast[MutUnsafeUntrackedOrigin]().unsafe_take_pointee()


@always_inline
def fillplace[T: Movable](ref place: T, var value: T):
    """Stores a value in an empty place. Nothing is released."""
    Pointer(to=place).unsafe_mut_cast[True]().unsafe_origin_cast[MutUnsafeUntrackedOrigin]().unsafe_write(value^)


@always_inline
def exchangeplace[T: Movable](ref place: T, var value: T) -> T:
    """`replace(place, value)`: the old value is the result."""
    var old = takefrom(place)
    fillplace(place, value^)
    return old^


@always_inline
def takeoption[T: Movable](var value: Optional[T]) -> T:
    """The value in an optional that has one. The optional ends."""
    var inside = value.unsafe_take()
    value^.deinit_assert_empty()
    return inside^


@always_inline
def flatoption[T: Movable](var value: Optional[Optional[T]]) -> Optional[T]:
    """Absence if either of the two is absent."""
    if value is None:
        value^.deinit_assert_empty()
        return None
    return takeoption(value^)


@always_inline
def forget[T: Movable](var value: T):
    """The end of a value whose parts are gone already."""
    MaybeUninit(value^).unsafe_forget()


@always_inline
def valueas[S: Movable, //, T: Movable](var value: S) -> T:
    """The same value with the wildcards for its loans."""
    var result = takefrom(Pointer(to=value).unsafe_bitcast[T]()[])
    forget(value^)
    return result^


@always_inline
def onwards[T: Movable](var value: T) -> T:
    """Gives a new value a place of its own before it goes on."""
    return value^


struct Which[number: Int](TrivialRegisterPassable):
    """Names one of several constructors of a class."""

    @always_inline
    def __init__(out self):
        pass


struct Space[T: Movable](Movable):
    """The storage of a variable that is empty on some ways. The generated code knows when, and releases. It moves only with the frame
    that contains it, and that is before something is in it."""

    var value: MaybeUninit[Self.T]

    @always_inline
    def __init__(out self):
        self.value = MaybeUninit[Self.T]()

    @always_inline
    def __init__(out self, *, deinit move: Self):
        self.value = MaybeUninit[Self.T]()
        move.value^.unsafe_forget()

    @always_inline
    def __deinit__(deinit self):
        self.value^.unsafe_forget()

    @always_inline
    def at(ref self) -> ref[Around[origin_of(self).mut]] Self.T:
        return Pointer(to=self.value.unsafe_assume_init()).unsafe_origin_cast[Around[origin_of(self).mut]]()[]

    @always_inline
    def fill(mut self, var value: Self.T):
        self.value.unsafe_write(value^)

    @always_inline
    def take(mut self) -> Self.T:
        return self.value.unsafe_ptr().unsafe_take_pointee()


trait Planned(Movable):
    """A type whose release has a moment in the program. `Error` is `Failure`, or `Never` if the release cannot fail."""

    comptime Error: Movable & Deinitable

    def release(deinit self) raises Self.Error:
        ...


# If one of several releases fails, the others still run, and the last error goes on.


def releasemaybe[T: Planned](var value: Optional[T]) raises T.Error:
    if value is None:
        value^.deinit_assert_empty()
        return
    var inside = value.unsafe_take()
    value^.deinit_assert_empty()
    inside^.release()


def releaselist[T: Planned](var value: List[T]) raises T.Error:
    var pending: Optional[T.Error] = None
    while len(value) > 0:
        var last = value.pop()
        try:
            last^.release()
        except error:
            pending = error^
    value^.deinit_with(forget[T])
    if pending:
        raise pending.unsafe_take()


def releasearray[T: Planned, count: Int](var value: Array[T, count]) raises T.Error:
    var pending: Optional[T.Error] = None
    for i in range(count - 1, -1, -1):
        try:
            takefrom(value.unsafe_get(i)).release()
        except error:
            pending = error^
    forget(value^)
    if pending:
        raise pending.unsafe_take()
