# Waiting for descriptors with `epoll` of Linux.

from std.ffi import external_call, get_errno
from .inbox import Token
from .loop import Loop, Outside, now


comptime readmask: UInt32 = 0x001
comptime writemask: UInt32 = 0x004
comptime brokenmask: UInt32 = 0x018
comptime oncemask: UInt32 = 1 << 30
comptime controladd: Int32 = 1
comptime controlremove: Int32 = 2
comptime controlchange: Int32 = 3
comptime errormissing: Int32 = 2
comptime errorpermission: Int32 = 1
comptime errorthere: Int32 = 17


@no_inline
def keep(time: Array[Int64, 2]):
    """The kernel has only the address as a number, so the value has to stay until here."""
    pass


struct Watch(ImplicitlyCopyable, Movable):
    """The two waits that a descriptor can have. `known` says that the kernel has it, unless it was closed meanwhile."""

    var reader: Optional[Token]
    var writer: Optional[Token]
    var known: Bool

    def __init__(out self):
        self.reader = None
        self.writer = None
        self.known = False


def measureidle(mut loop: Loop):
    """Count time in blocking polls on this loop from the first request."""
    if not loop.outside:
        loop.outside = Outside()
    ref poller = loop.outside.value().poller
    if not poller.idle:
        poller.idle = UInt64(0)


def idletime(loop: Loop) -> UInt64:
    if loop.outside:
        ref idle = loop.outside.value().poller.idle
        if idle:
            return idle.value()
    return 0


struct Poller(Movable):
    var descriptor: Int32
    var bell: Int32
    var idle: Optional[UInt64]
    # By descriptor. The system gives the smallest free number, so the list stays short.
    var watches: List[Watch]
    # The answers of the kernel: 12 bytes each on Linux x64, first the mask, then the descriptor.
    var events: Array[UInt32, 192]

    def __init__(out self, bell: Int32):
        # EPOLL_CLOEXEC
        self.descriptor = external_call["epoll_create1", Int32](Int32(0o2000000))
        self.bell = bell
        self.idle = None
        self.watches = {}
        self.events = Array[UInt32, 192](fill=0)
        _ = self.control(controladd, bell, readmask)

    def __deinit__(deinit self):
        _ = external_call["close", Int32](self.descriptor)

    def control(self, operation: Int32, descriptor: Int32, mask: UInt32) -> Int32:
        """Zero, or the number of the error."""
        var event = Array[UInt32, 3](fill=0)
        event[0] = mask
        event[1] = UInt32(descriptor)
        var result = external_call["epoll_ctl", Int32](self.descriptor, operation, descriptor, Pointer(to=event))
        return 0 if result == 0 else Int32(get_errno().value)

    def arm(mut self, descriptor: Int32) -> Int32:
        """Asks for one answer for the waits that the descriptor has now."""
        ref watch = self.watches[Int(descriptor)]
        var mask = oncemask
        if watch.reader:
            mask |= readmask
        if watch.writer:
            mask |= writemask
        var error = self.control(controlchange if watch.known else controladd, descriptor, mask)
        # The number was closed and opened again, or something else has it in this set already.
        if error == errormissing:
            error = self.control(controladd, descriptor, mask)
        elif error == errorthere:
            error = self.control(controlchange, descriptor, mask)
        watch.known = error == 0
        return error

    def watch(mut self, descriptor: Int32, writing: Bool, token: Token) raises -> Bool:
        """False if the descriptor never waits, as a regular file."""
        if descriptor < 0:
            raise Error("The descriptor is not open")
        while len(self.watches) <= Int(descriptor):
            self.watches.append(Watch())
        ref watch = self.watches[Int(descriptor)]
        if watch.writer if writing else watch.reader:
            raise Error("The descriptor has a wait of this kind already")
        if writing:
            watch.writer = token
        else:
            watch.reader = token
        var error = self.arm(descriptor)
        if error == 0:
            return True
        self.forget(descriptor, writing)
        if error == errorpermission:
            return False
        raise Error("The descriptor is not open")

    def forget(mut self, descriptor: Int32, writing: Bool):
        ref watch = self.watches[Int(descriptor)]
        if writing:
            watch.writer = None
        else:
            watch.reader = None

    def end(mut self, descriptor: Int32, writing: Bool):
        """The wait was closed before its answer."""
        self.forget(descriptor, writing)
        ref watch = self.watches[Int(descriptor)]
        if watch.reader or watch.writer:
            _ = self.arm(descriptor)
        else:
            self.remove(descriptor)

    def remove(mut self, descriptor: Int32):
        ref watch = self.watches[Int(descriptor)]
        if watch.known:
            _ = self.control(controlremove, descriptor, 0)
            watch.known = False

    def interrupt(mut self, descriptor: Int32, mut ready: List[Token]):
        """Detach both directions while the descriptor still belongs to us."""
        if descriptor < 0 or Int(descriptor) >= len(self.watches):
            return
        ref watch = self.watches[Int(descriptor)]
        if not watch.reader and not watch.writer:
            return
        self.answer(descriptor, readmask | writemask, ready)
        self.remove(descriptor)

    @always_inline
    def poll(mut self, address: Int) -> Int32:
        return external_call["epoll_pwait2", Int32](self.descriptor, Pointer(to=self.events), Int32(64), address, Int(0))

    def sleep(mut self, limit: Optional[UInt64], mut ready: List[Token]) -> Bool:
        """Waits for an answer, at most `limit` nanoseconds. True if the bell rang."""
        # Seconds and nanoseconds. Without a limit the kernel gets no address.
        var time = Array[Int64, 2](fill=0)
        var address = 0
        if limit:
            time[0] = Int64(limit.value() // 1_000_000_000)
            time[1] = Int64(limit.value() % 1_000_000_000)
            address = Int(Pointer(to=time))
        var count: Int32
        if self.idle and (not limit or limit.value() != 0):
            var start = now()
            count = self.poll(address)
            self.idle = self.idle.value() + (now() - start)
        else:
            count = self.poll(address)
        keep(time)
        var rang = False
        for position in range(Int(count)):
            var mask = self.events[position * 3]
            var descriptor = Int32(self.events[position * 3 + 1])
            if descriptor == self.bell:
                rang = True
            else:
                self.answer(descriptor, mask, ready)
        return rang

    def answer(mut self, descriptor: Int32, mask: UInt32, mut ready: List[Token]):
        ref watch = self.watches[Int(descriptor)]
        var broken = (mask & brokenmask) != 0
        if watch.reader and (broken or (mask & readmask) != 0):
            ready.append(watch.reader.value())
            watch.reader = None
        if watch.writer and (broken or (mask & writemask) != 0):
            ready.append(watch.writer.value())
            watch.writer = None
        # The answer ended both, and one of them still waits.
        if watch.reader or watch.writer:
            _ = self.arm(descriptor)
