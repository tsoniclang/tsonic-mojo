# Function values: a pointer to the environment and the code that gets it as its first input.

from .fault import Failure
from .loop import Loop
from .place import Change, Read

comptime Give = def(Pointer[NoneType, Read], mut Loop) raises Failure thin -> None


struct Head(ImplicitlyCopyable):
    """What every environment begins with: the function that releases it, or none."""

    var give: Optional[Give]

    def __init__(out self, give: Optional[Give]):
        self.give = give


# The environment of a declared function.
comptime nohead = Head(None)


struct Function[Code: ImplicitlyCopyable & Deinitable, r: ImmOrigin](
    Movable, not Deinitable else "a defect of the compiler: a function value that is not released"
):
    var object: Pointer[Head, Self.r]
    var code: Self.Code

    @always_inline
    def __init__(out self, object: Pointer[Head, Self.r], code: Self.Code):
        self.object = object
        self.code = code.copy()

    @always_inline
    def release(deinit self, mut loop: Loop) raises Failure:
        var give = self.object[].give
        if give:
            give.unsafe_value()(self.object.unsafe_bitcast[NoneType]().unsafe_origin_cast[Read](), loop)


struct FunctionLoan[Code: ImplicitlyCopyable & Deinitable, r: ImmOrigin](ImplicitlyCopyable):
    """A loan for reading of a function value. It owns nothing."""

    var object: Pointer[Head, Self.r]
    var code: Self.Code

    @always_inline
    def __init__(out self, value: Function[Self.Code, Self.r]):
        self.object = value.object
        self.code = value.code.copy()


@always_inline
def known[T: AnyType](object: Pointer[Head, Read]) -> Pointer[T, Read]:
    """The environment with its own type. Only at the beginning of the code of a closure."""
    return object.unsafe_bitcast[T]()


@always_inline
def knownmut[T: AnyType](object: Pointer[Head, Read]) -> Pointer[T, Change]:
    """The same for a closure that changes its captures."""
    return object.unsafe_bitcast[T]().unsafe_mut_cast[True]().unsafe_origin_cast[Change]()
