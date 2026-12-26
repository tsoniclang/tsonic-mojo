# What arrives from other threads. The inbox is a block of its own that lives as long as the loop or a sender.

from std.atomic import Atomic
from std.ffi import external_call
from std.memory.alloc import unsafe_alloc


comptime Raw = Pointer[NoneType, MutUntrackedOrigin]
comptime Drop = def(Raw) thin -> None


struct Token(ImplicitlyCopyable, Movable):
    """One wait: a place in the loop, and which of its turns. A token of an earlier turn is good for nothing."""

    var slot: UInt32
    var turn: UInt32

    @always_inline
    def __init__(out self, slot: UInt32, turn: UInt32):
        self.slot = slot
        self.turn = turn


struct Lock(Movable):
    """The mutex of the operating system: 40 bytes on Linux x64, and zero is an open one. Other threads write these bytes
    while this one waits. So they have a block of their own, and only its address is here: a loan of them for change would
    tell the compiler that nobody else touches them."""

    var at: Pointer[Array[UInt64, 5], MutUntrackedOrigin]

    def __init__(out self):
        self.at = unsafe_alloc[Array[UInt64, 5]](1)
        self.at.unsafe_write(Array[UInt64, 5](fill=0))

    def __deinit__(deinit self):
        _ = external_call["pthread_mutex_destroy", Int32](self.at)
        self.at.unsafe_free()

    @always_inline
    def enter(self):
        _ = external_call["pthread_mutex_lock", Int32](self.at)

    @always_inline
    def leave(self):
        _ = external_call["pthread_mutex_unlock", Int32](self.at)


struct Condition(Movable):
    """The condition of the operating system: 48 bytes on Linux x64. The bytes are in a block like those of a lock."""

    var at: Pointer[Array[UInt64, 6], MutUntrackedOrigin]

    def __init__(out self):
        self.at = unsafe_alloc[Array[UInt64, 6]](1)
        self.at.unsafe_write(Array[UInt64, 6](fill=0))

    def __deinit__(deinit self):
        _ = external_call["pthread_cond_destroy", Int32](self.at)
        self.at.unsafe_free()

    def wait(self, lock: Lock):
        """Opens the lock while it sleeps. What the lock protects has to be read again afterwards."""
        _ = external_call["pthread_cond_wait", Int32](self.at, lock.at)

    def one(self):
        _ = external_call["pthread_cond_signal", Int32](self.at)

    def all(self):
        _ = external_call["pthread_cond_broadcast", Int32](self.at)


@fieldwise_init
struct Payload(Movable):
    var body: Raw
    var drop: Drop


struct Letter(Movable):
    """An outcome on its way to a wait: a block with an `Outcome`, or only a sign that something has happened."""

    var to: Token
    var payload: Optional[Payload]

    def __init__(out self, to: Token):
        self.to = to
        self.payload = None

    def __init__(out self, to: Token, body: Raw, drop: Drop):
        self.to = to
        self.payload = Payload(body, drop)

    def __deinit__(deinit self):
        if self.payload:
            self.payload.value().drop(self.payload.value().body)

    def open(deinit self) -> Optional[Raw]:
        if not self.payload:
            return None
        return self.payload.value().body


struct Inbox(Movable):
    """Nothing gets the whole of it as `mut self`, because its parts change at different times (see `Pool`)."""

    var lock: Lock
    var letters: List[Letter]
    # The loop is gone, and nobody takes a letter any more.
    var closed: Bool
    # A descriptor that wakes the loop.
    var bell: Int32
    var owners: Atomic[Int32]

    def __init__(out self):
        self.lock = Lock()
        self.letters = {}
        self.closed = False
        # EFD_CLOEXEC | EFD_NONBLOCK
        self.bell = external_call["eventfd", Int32](UInt32(0), Int32(0o2004000))
        self.owners = Atomic[Int32](1)


struct InboxShare(Movable):
    """One of the owners of an inbox."""

    var at: Pointer[Inbox, MutUntrackedOrigin]

    def __init__(out self):
        self.at = unsafe_alloc[Inbox](1)
        self.at.unsafe_write(Inbox())

    def __init__(out self, *, other: Self):
        self.at = other.at
        _ = self.at[].owners.fetch_add(1)

    def __deinit__(deinit self):
        if self.at[].owners.fetch_sub(1) != 1:
            return
        _ = external_call["close", Int32](self.at[].bell)
        self.at.unsafe_deinit_pointee()
        self.at.unsafe_free()

    def post(self, var letter: Letter):
        """On any thread. A letter that comes too late is released by the sender."""
        var one: UInt64 = 1
        self.at[].lock.enter()
        var closed = self.at[].closed
        if not closed:
            self.at[].letters.append(letter^)
            # The loop owns the bell until it closes the inbox, which needs the lock.
            _ = external_call["write", Int](self.at[].bell, Pointer(to=one), UInt64(8))
            self.at[].lock.leave()
            return
        self.at[].lock.leave()
        _ = letter^

    def collect(self) -> List[Letter]:
        """Everything that has arrived, in its order."""
        var count: UInt64 = 0
        var all = List[Letter]()
        _ = external_call["read", Int](self.at[].bell, Pointer(to=count), UInt64(8))
        self.at[].lock.enter()
        swap(all, self.at[].letters)
        self.at[].lock.leave()
        return all^

    def close(self):
        """After this no sender adds anything. What is there already is released after the lock, by this thread."""
        var all = List[Letter]()
        self.at[].lock.enter()
        self.at[].closed = True
        swap(all, self.at[].letters)
        self.at[].lock.leave()
        _ = all^
