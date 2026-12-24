# Sequences whose frame is in a block of its own.
# Structure only: every function is a stub.
# Owns: a sequence whose frame is in a block of its own, as a value that can be stored.
# Not here: a sequence in a loop whose frame lies in place (`emit/suspend`), the frames themselves.
# Design: LLD 05 sections 7 and 8. tsonic-js uses the generators of JavaScript in src/runtime/sequence.mjs; here a table at the head of the frame has the
# functions `step`, `item` and `close`.
# Steps: 1. `Head` of the frame: the three functions; 2. `step`, `item`, `close` call them with the address; 3. the asynchronous form, whose step can wait.
# Proved by: loops/sequences*, test/runtime/sequence.mojo with a frame written by hand.

from .fault import Failure, missing
from .loop import Loop


struct Sequence[T: Movable](Movable, not Deinitable else "a defect of the compiler: a sequence that is not closed"):
    """The address of the frame. The frame begins with the functions for the next step, the item and the end."""

    var frame: Pointer[NoneType, MutUntrackedOrigin]

    def __init__(out self, frame: Pointer[NoneType, MutUntrackedOrigin]):
        self.frame = frame

    def step(mut self, mut loop: Loop) raises Failure -> Bool:
        """True if there is an item."""
        missing("Sequence.step")

    def item(mut self) -> Self.T:
        """Moves the item out of the frame, once after each step that gave one."""
        missing("Sequence.item")

    def close(deinit self, mut loop: Loop) raises Failure:
        missing("Sequence.close")


struct AsyncSequence[T: Movable](Movable, not Deinitable else "a defect of the compiler: a sequence that is not closed"):
    """The address of the frame. The frame begins with the functions for the next step, the item and the end."""

    var frame: Pointer[NoneType, MutUntrackedOrigin]

    def __init__(out self, frame: Pointer[NoneType, MutUntrackedOrigin]):
        self.frame = frame

    def step(mut self, mut loop: Loop) raises Failure -> UInt8:
        """0 for the end, 1 for an item, 2 if it waits."""
        missing("AsyncSequence.step")

    def item(mut self) -> Self.T:
        """Moves the item out of the frame, once after each step that gave one."""
        missing("AsyncSequence.item")

    def close(deinit self, mut loop: Loop) raises Failure:
        missing("AsyncSequence.close")
