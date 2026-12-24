# Loans, places that Mojo does not follow, and types whose release is planned.

from std.memory import MaybeUninit

comptime Read = ImmUnsafeAnyOrigin
comptime Change = MutUnsafeAnyOrigin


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
    """Access for change to an `Atomic` or a `Mutex` behind a loan for reading. For no other type."""
    return Pointer(to=place).unsafe_mut_cast[True]().unsafe_origin_cast[Change]()


@always_inline
def weaken[T: AnyType](loan: Pointer[T, Change]) -> Pointer[T, Read]:
    """From a loan for change to one for reading."""
    return loan.unsafe_mut_cast[False]().unsafe_origin_cast[Read]()


@always_inline
def lendmaybe[T: Movable](ref place: Optional[T]) -> Optional[Pointer[T, Read]]:
    """The loan of `T | null`: of what is inside, or `None`."""
    if place is None:
        return None
    return lend(place.unsafe_value())


struct UnionLoan[r: ImmOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
    """The loan for reading of any union: a pointer to the arm, or the bits of a number, and the tag of the arm."""

    var word: UInt64
    var tag: UInt32

    @always_inline
    def __init__(out self, word: UInt64, tag: UInt32):
        self.word = word
        self.tag = tag


@always_inline
def armloan[T: AnyType](loan: Pointer[T, Read], tag: UInt32) -> UnionLoan[Read]:
    """The loan of an arm as the loan of a union."""
    var pointer = loan
    return UnionLoan[Read](Pointer(to=pointer).unsafe_bitcast[UInt64]()[], tag)


@always_inline
def armnumber[T: TrivialRegisterPassable](value: T, tag: UInt32) -> UnionLoan[Read]:
    """The same for an arm that is a number or a truth value."""
    var word: UInt64 = 0
    Pointer(to=word).unsafe_bitcast[T]()[] = value
    return UnionLoan[Read](word, tag)


@always_inline
def loanarm[T: AnyType](loan: UnionLoan[Read]) -> Pointer[T, Read]:
    """The arm behind the loan, after a test."""
    var word = loan.word
    return Pointer(to=word).unsafe_bitcast[Pointer[T, Read]]()[]


@always_inline
def loannumber[T: TrivialRegisterPassable](loan: UnionLoan[Read]) -> T:
    var word = loan.word
    return Pointer(to=word).unsafe_bitcast[T]()[]


@always_inline
def unionarm[T: AnyType](ref words: Array[UInt64, _]) -> ref[words] T:
    """An arm in the words of a stored union."""
    return Pointer(to=words).unsafe_bitcast[T]()[]


@always_inline
def putarm[T: Movable](mut words: Array[UInt64, _], var value: T):
    Pointer(to=words).unsafe_bitcast[T]().unsafe_write(value^)


@always_inline
def droparm[T: Movable & Deinitable](mut words: Array[UInt64, _]):
    """The end of an arm that Mojo releases by itself."""
    _ = takefrom(unionarm[T](words))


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
def forget[T: Movable](var value: T):
    """The end of a value whose parts are gone already."""
    MaybeUninit(value^).unsafe_forget()


@always_inline
def onwards[T: Movable](var value: T) -> T:
    """Gives a new value a place of its own before it goes on."""
    return value^


struct Which[number: Int](TrivialRegisterPassable):
    """Names one of several constructors of a class."""

    @always_inline
    def __init__(out self):
        pass


struct Space[T: Movable](not Movable):
    """The storage of a variable that is empty on some ways. The generated code knows when, and releases."""

    var value: MaybeUninit[Self.T]

    @always_inline
    def __init__(out self):
        self.value = MaybeUninit[Self.T]()

    @always_inline
    def __deinit__(deinit self):
        self.value^.unsafe_forget()

    @always_inline
    def at(ref self) -> ref[self] Self.T:
        return self.value.unsafe_assume_init()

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


struct WideLoan[r: ImmOrigin](ImplicitlyCopyable):
    """The loan for reading of a union with an arm whose loan needs more than one word."""

    var words: Array[UInt64, 3]
    var tag: UInt32

    def __init__(out self, tag: UInt32):
        self.words = Array[UInt64, 3](fill=0)
        self.tag = tag

    def __init__(out self, *, copy: Self):
        self.words = copy.words.copy()
        self.tag = copy.tag


@always_inline
def widearm[T: ImplicitlyCopyable & Deinitable](loan: T, tag: UInt32) -> WideLoan[Read]:
    """The loan of an arm as the loan of the union."""
    var result = WideLoan[Read](tag)
    Pointer(to=result.words).unsafe_bitcast[T]().unsafe_write(loan)
    return result


@always_inline
def loanwide[T: ImplicitlyCopyable & Deinitable](loan: WideLoan[Read]) -> T:
    """The loan of the arm that is there."""
    return Pointer(to=loan.words).unsafe_bitcast[T]()[]
