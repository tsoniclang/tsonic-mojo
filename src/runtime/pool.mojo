# Threads for work that blocks. The pool is a block that lives as long as the loop or one of its threads.

from std.atomic import Atomic
from std.ffi import external_call
from std.memory.alloc import unsafe_alloc

from .inbox import Drop, Lock, Raw
from .task import Sender, Work


comptime most = 4


struct Job[W: Work](Movable):
    var work: Self.W
    var sender: Sender[Self.W.Result]

    def __init__(out self, var work: Self.W, var sender: Sender[Self.W.Result]):
        self.work = work^
        self.sender = sender^

    def run(deinit self):
        try:
            self.sender^.send(self.work^.run())
        except error:
            self.sender^.fail(String(error))


struct Order(Movable):
    """A job that does not know its type. One that is never run is released, and its sender gives an error."""

    var at: Raw
    var run: def(Raw) thin -> None
    var drop: Drop

    def __init__[W: Work](out self, var job: Job[W]):
        var at = unsafe_alloc[Job[W]](1)
        at.unsafe_write(job^)
        self.at = at.unsafe_bitcast[NoneType]()
        self.run = runjob[W]
        self.drop = dropjob[W]

    def __deinit__(deinit self):
        self.drop(self.at)

    def execute(deinit self):
        self.run(self.at)


def runjob[W: Work](at: Raw):
    var job = at.unsafe_bitcast[Job[W]]()
    var value = job.unsafe_take_pointee()
    job.unsafe_free()
    value^.run()


def dropjob[W: Work](at: Raw):
    var job = at.unsafe_bitcast[Job[W]]()
    job.unsafe_deinit_pointee()
    job.unsafe_free()


struct Pool(Movable):
    var lock: Lock
    # The condition of the operating system: 48 bytes on Linux x64.
    var condition: Array[UInt64, 6]
    # In the order in which they came. Those before `first` are taken.
    var orders: List[Optional[Order]]
    var first: Int
    var threads: Int
    var idle: Int
    var closed: Bool
    var owners: Atomic[Int32]

    def __init__(out self):
        self.lock = Lock()
        self.condition = Array[UInt64, 6](fill=0)
        self.orders = {}
        self.first = 0
        self.threads = 0
        self.idle = 0
        self.closed = False
        self.owners = Atomic[Int32](1)

    def next(mut self) -> Optional[Order]:
        """Under the lock: the next order, or nothing."""
        if self.first == len(self.orders):
            return None
        var order = self.orders[self.first].take()
        self.first += 1
        if self.first == len(self.orders):
            self.orders.clear()
            self.first = 0
        return order^


struct PoolShare(Movable):
    """One of the owners of a pool."""

    var at: Pointer[Pool, MutUntrackedOrigin]

    def __init__(out self):
        self.at = unsafe_alloc[Pool](1)
        self.at.unsafe_write(Pool())

    def __init__(out self, *, at: Raw):
        self.at = at.unsafe_bitcast[Pool]()

    def __deinit__(deinit self):
        if self.at[].owners.fetch_sub(1) == 1:
            self.at.unsafe_deinit_pointee()
            self.at.unsafe_free()

    def add[W: Work](self, var work: W, var sender: Sender[W.Result]):
        var order = Order(Job[W](work^, sender^))
        self.at[].lock.enter()
        self.at[].orders.append(order^)
        var more = len(self.at[].orders) - self.at[].first > self.at[].idle and self.at[].threads < most
        if more:
            self.at[].threads += 1
        _ = external_call["pthread_cond_signal", Int32](Pointer(to=self.at[].condition))
        self.at[].lock.leave()
        if more:
            self.start()

    def start(self):
        var thread: UInt64 = 0
        _ = self.at[].owners.fetch_add(1)
        var error = external_call["pthread_create", Int32](Pointer(to=thread), Int(0), serve, self.at.unsafe_bitcast[NoneType]())
        if error == 0:
            _ = external_call["pthread_detach", Int32](thread)
            return
        # The system has no thread left. If the pool has none at all, the work runs here.
        _ = self.at[].owners.fetch_sub(1)
        self.at[].lock.enter()
        self.at[].threads -= 1
        var order: Optional[Order] = None
        if self.at[].threads == 0:
            order = self.at[].next()
        self.at[].lock.leave()
        if order:
            order.take().execute()

    def close(self):
        """Work that has not begun is released, and nobody waits for the rest."""
        var left = List[Optional[Order]]()
        self.at[].lock.enter()
        self.at[].closed = True
        swap(left, self.at[].orders)
        self.at[].first = 0
        _ = external_call["pthread_cond_broadcast", Int32](Pointer(to=self.at[].condition))
        self.at[].lock.leave()
        _ = left^


def serve(at: Raw) abi(.c) -> Raw:
    """A thread of the pool, until the loop ends."""
    var share = PoolShare(at=at)
    ref pool = share.at[]
    pool.lock.enter()
    while True:
        var order = pool.next()
        if order:
            pool.lock.leave()
            order.take().execute()
            pool.lock.enter()
        elif pool.closed:
            break
        else:
            pool.idle += 1
            _ = external_call["pthread_cond_wait", Int32](Pointer(to=pool.condition), Pointer(to=pool.lock))
            pool.idle -= 1
    pool.lock.leave()
    _ = share^
    return at
