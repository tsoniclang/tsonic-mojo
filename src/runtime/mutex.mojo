# The lock of the language: a value that one thread at a time can use. A second attempt of the thread that has it is a failure.

from std.atomic import Atomic
from std.ffi import external_call
from std.sys import CompilationTarget

from .fault import Failure, reentry
from .place import Change, Planned, Read, lendstate

# futex(2) on Linux x64: the call, and what it is for.
comptime futexcall = 202
comptime futexwait: Int32 = 128
comptime futexwake: Int32 = 129
comptime attempts = 64


@always_inline
def cell[T: Movable & Deinitable](ref place: T) -> ref[Change] Atomic[T]:
    """Several threads change these fields, so they are reached only through their address."""
    return lendstate(place).unsafe_bitcast[Atomic[T]]()[]


struct Mutex[T: AnyType](Movable where conforms_to(T, Movable), Deinitable where conforms_to(T, Deinitable)):
    # The thread that has the lock, or 0.
    var owner: UInt64
    # Changes with each `leave` for which somebody waits.
    var turn: Int32
    var waiting: Int32
    var value: Self.T

    def __init__(out self, var value: Self.T) where conforms_to(Self.T, Movable):
        self.owner = 0
        self.turn = 0
        self.waiting = 0
        self.value = value^

    def take(deinit self) -> Self.T where conforms_to(Self.T, Movable):
        """The end of the lock. What it protects is released by its own rules."""
        return self.value^

    def enter(self, thread: UInt64):
        var free: UInt64 = 0
        if cell(self.owner).compare_exchange(free, thread):
            return
        self.wait(thread)

    @no_inline
    def wait(self, thread: UInt64):
        """Tries for a short time and then sleeps."""
        for _ in range(attempts):
            var free: UInt64 = 0
            if cell(self.owner).compare_exchange(free, thread):
                return
        _ = cell(self.waiting).fetch_add(1)
        while True:
            var turn = cell(self.turn).load()
            var free: UInt64 = 0
            if cell(self.owner).compare_exchange(free, thread):
                break
            sleep(lendstate(self.turn), turn)
        _ = cell(self.waiting).fetch_sub(1)

    def leave(self):
        cell(self.owner).store(0)
        if cell(self.waiting).load() != 0:
            _ = cell(self.turn).fetch_add(1)
            wake(lendstate(self.turn))


def sleep(turn: Pointer[Int32, Change], seen: Int32):
    """Until somebody calls `wake`, unless the number is another one already."""
    comptime if CompilationTarget.is_linux():
        _ = external_call["syscall", Int](futexcall, turn, futexwait, seen, 0, 0, 0)
    else:
        _ = external_call["sched_yield", Int32]()


def wake(turn: Pointer[Int32, Change]):
    comptime if CompilationTarget.is_linux():
        _ = external_call["syscall", Int](futexcall, turn, futexwake, Int32(1), 0, 0, 0)


struct Guard[T: Movable, r: ImmOrigin](Planned, not Deinitable else "a defect of the compiler: a guard that is not released"):
    comptime Error = Never
    var mutex: Pointer[Mutex[Self.T], Self.r]

    def __init__(out self, mutex: Pointer[Mutex[Self.T], Self.r]):
        self.mutex = mutex

    @always_inline
    def at(self) -> ref[Change] Self.T:
        """What the lock protects."""
        return lendstate(self.mutex[].value)[]

    def release(deinit self):
        self.mutex[].leave()


def lockmutex[T: Movable](ref mutex: Mutex[T], place: StaticString) raises Failure -> Guard[T, Read]:
    """Waits until the lock is free. If this thread has it already, that is the failure `reentry`."""
    var thread = external_call["pthread_self", UInt64]()
    if cell(mutex.owner).load() == thread:
        raise reentry(place)
    mutex.enter(thread)
    return Guard[T, Read](Pointer(to=mutex).unsafe_mut_cast[False]().unsafe_origin_cast[Read]())
