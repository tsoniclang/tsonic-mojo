# Interface values: a pointer to the object and one to the table with the functions of its type.

from .fault import Failure
from .function import Give
from .loop import Loop
from .place import Read


struct View[Table: AnyType, r: ImmOrigin](Movable, not Deinitable else "a defect of the compiler: an interface value that is not released"):
    """An owned interface value. Its object is in a block, and its table begins with the function that releases it."""

    var object: Pointer[NoneType, Self.r]
    var table: Pointer[Self.Table, ImmStaticOrigin]

    @always_inline
    def __init__(out self, object: Pointer[NoneType, Self.r], table: Pointer[Self.Table, ImmStaticOrigin]):
        self.object = object
        self.table = table

    @always_inline
    def release(deinit self, mut loop: Loop) raises Failure:
        var give = self.table.unsafe_bitcast[Give]()[]
        give(self.object.unsafe_origin_cast[Read](), loop)


struct ViewLoan[Table: AnyType, r: ImmOrigin](ImplicitlyCopyable):
    """A loan for reading of an interface value. It owns nothing. `count` belongs to a slice."""

    var object: Pointer[NoneType, Self.r]
    var table: Pointer[Self.Table, ImmStaticOrigin]
    var count: UInt32

    @always_inline
    def __init__(out self, object: Pointer[NoneType, Self.r], table: Pointer[Self.Table, ImmStaticOrigin], count: UInt32 = 0):
        self.object = object
        self.table = table
        self.count = count

    @always_inline
    def __init__(out self, value: View[Self.Table, Self.r]):
        self.object = value.object
        self.table = value.table
        self.count = 0


@always_inline
def objectof[T: AnyType](place: Pointer[T, Read]) -> Pointer[NoneType, Read]:
    """The address of an object without its type."""
    return place.unsafe_bitcast[NoneType]()


@always_inline
def seen[T: AnyType](object: Pointer[NoneType, Read]) -> Pointer[T, Read]:
    """The object with its own type. Only at the beginning of a function in a table."""
    return object.unsafe_bitcast[T]()
