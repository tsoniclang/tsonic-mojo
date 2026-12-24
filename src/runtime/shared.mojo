# `Shared` and `Weak`: a block with a strong count, a weak count and the value.

from .fault import missing
from .place import Planned, Read


struct Shared[T: Movable, atomic: Bool](Movable, not Deinitable else "a defect of the compiler: an owner that is not released"):
    """`atomic` is false if no owner of the block can reach another thread. The counts are reached only through their address."""

    var block: Pointer[Self.T, MutUntrackedOrigin]

    def __init__(out self, var value: Self.T):
        missing("Shared")


struct Weak[T: Movable, atomic: Bool](Movable, not Deinitable else "a defect of the compiler: a weak owner that is not released"):
    var block: Pointer[Self.T, MutUntrackedOrigin]

    def __init__(out self, block: Pointer[Self.T, MutUntrackedOrigin]):
        self.block = block


def sharedvalue[T: Movable, atomic: Bool](owner: Shared[T, atomic]) -> Pointer[T, Read]:
    """The value behind an owner."""
    missing("sharedvalue")


def shareagain[T: Movable, atomic: Bool](owner: Shared[T, atomic]) -> Shared[T, atomic]:
    """One more strong owner."""
    missing("shareagain")


def weakof[T: Movable, atomic: Bool](owner: Shared[T, atomic]) -> Weak[T, atomic]:
    missing("weakof")


def weakagain[T: Movable, atomic: Bool](owner: Weak[T, atomic]) -> Weak[T, atomic]:
    missing("weakagain")


def upgradeweak[T: Movable, atomic: Bool](owner: Weak[T, atomic]) -> Optional[Shared[T, atomic]]:
    """A strong owner if the count is not 0, in one step with the test."""
    missing("upgradeweak")


def dropshared[T: Movable & Deinitable, atomic: Bool](var owner: Shared[T, atomic]):
    """The last owner ends the value and then gives up its weak count."""
    missing("dropshared")


def releaseshared[T: Planned, atomic: Bool](var owner: Shared[T, atomic]) raises T.Error:
    """The same for a value with a planned release. The strong count is 0 before the release begins."""
    missing("releaseshared")


def dropweak[T: Movable, atomic: Bool](var owner: Weak[T, atomic]):
    missing("dropweak")
