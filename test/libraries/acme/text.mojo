"""Texts."""
comptime WIDTH: Int = 3
def pad(text: String, width: Int = 4) raises -> String:
    """Pads.

    Args:
        text: The text.
        width: Must not be negative.

    Returns:
        The text.
    """
    return text
def first[T: Copyable, //, o: ImmOrigin](view: Span[T, o]) -> ref[o] T:
    return view[0]
trait Shape:
    def area(self) -> Float64: ...
struct Box(Copyable, Movable, Shape):
    """A box."""
    var width: Float64
    def __init__(out self, width: Float64): self.width = width
    @staticmethod
    def zero() -> Self: return Self(0)
    def area(self) -> Float64: return self.width
    def grow(mut self, by: Float64): self.width += by
