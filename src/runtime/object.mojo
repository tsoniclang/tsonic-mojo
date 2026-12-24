# Objects whose type only a number says: the environment of a function value, and the object of an interface value.

from std.os import abort

from .block import freeblock, makeblock
from .place import Around, Change, Read


@always_inline
def objectof[T: AnyType](ref place: T) -> Pointer[NoneType, Read]:
    """The address of an object without its type."""
    return Pointer(to=place).unsafe_mut_cast[False]().unsafe_bitcast[NoneType]().unsafe_origin_cast[Read]()


@always_inline
def noobject() -> Pointer[NoneType, Read]:
    """For a function without an environment."""
    return Pointer[NoneType, Read].unsafe_dangling()


def newobject[T: Movable](var value: T) -> Pointer[NoneType, Read]:
    """The object in a block of its own."""
    return makeblock(value^).unsafe_bitcast[NoneType]().unsafe_mut_cast[False]().unsafe_origin_cast[Read]()


@always_inline
def known[T: AnyType](object: Pointer[NoneType, _]) -> Pointer[T, Change]:
    """The object with its own type."""
    return object.unsafe_bitcast[T]().unsafe_mut_cast[True]().unsafe_origin_cast[Change]()


def takeobject[T: Movable](object: Pointer[NoneType, _]) -> T:
    """The object out of its block, which is freed."""
    var at = known[T](object).unsafe_origin_cast[MutUntrackedOrigin]()
    var value = at.unsafe_take_pointee()
    freeblock(at)
    return value^


def nofunction() -> Never:
    """For a type of which the program has no value."""
    abort("a defect of the compiler: a value without a function")
