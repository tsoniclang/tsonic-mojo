# The same as somebody would write it in Mojo: a struct with the state of the sequence, and one block for each task.
from std.memory import OwnedPointer


struct Numbers:
    var count: Int32
    var i: Int32

    def __init__(out self, count: Int32):
        self.count = count
        self.i = 0

    # A sequence can leave its function, and then its code is not known where it is asked.
    @no_inline
    def next(mut self) -> Optional[Int32]:
        while self.i < self.count:
            var item = self.i
            self.i += 1
            if item % 3 != 0:
                return item
        return None


def items(count: Int32) -> Int64:
    var rows = OwnedPointer(Numbers(count))
    var sum: Int64 = 0
    while True:
        var item = rows[].next()
        if item is None:
            return sum
        sum += Int64(item.value())


struct Frame(Movable):
    """What a task needs: where it goes on, what it waits for, and its result."""
    var state: Int
    var inner: Optional[OwnedPointer[Int32]]
    var result: Optional[Int32]

    def __init__(out self):
        self.state = 0
        self.inner = None
        self.result = None


def task[depth: Int](value: Int32) -> OwnedPointer[Frame]:
    var frame = OwnedPointer(Frame())
    comptime if depth == 1:
        frame[].result = value % 7
    else:
        var inner = task[depth - 1](value)
        frame[].result = inner[].result.value() + 1
    frame[].state = 1
    return frame^


def nested(count: Int32) -> Int32:
    var outer = OwnedPointer(Frame())
    var sum: Int32 = 0
    for i in range(count):
        sum = sum % 1000 + task[5](i)[].result.value()
    outer[].result = sum
    return sum
