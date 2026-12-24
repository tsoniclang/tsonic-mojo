# Sequences whose frame is in a block of its own.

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
