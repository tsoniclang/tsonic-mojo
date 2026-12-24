# The lock of the language: a value that one thread at a time can use.

from .fault import Failure, missing
from .place import Change, Planned, Read


struct Mutex[T: Movable](Movable, not Deinitable else "a defect of the compiler: a lock that is not released"):
    """The word that says which thread has the lock is changed by several threads, so it is reached only through its address."""

    var value: Self.T

    def __init__(out self, var value: Self.T):
        self.value = value^

    def take(deinit self) -> Self.T:
        """The end of the lock. What it protects is released by its own rules."""
        return self.value^


struct Guard[T: Movable, r: ImmOrigin](Planned, not Deinitable else "a defect of the compiler: a guard that is not released"):
    comptime Error = Never
    var mutex: Pointer[Mutex[Self.T], Self.r]

    def __init__(out self, mutex: Pointer[Mutex[Self.T], Self.r]):
        self.mutex = mutex

    def at(self) -> ref[Change] Self.T:
        """What the lock protects."""
        missing("Guard.at")

    def release(deinit self):
        missing("Guard.release")


def lockmutex[T: Movable](mutex: Pointer[Mutex[T], Read], place: StaticString) raises Failure -> Guard[T, Read]:
    """Waits until the lock is free. If this thread has it already, that is the failure `reentry`."""
    missing("lockmutex")
