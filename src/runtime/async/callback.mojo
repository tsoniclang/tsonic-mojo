from .fault import Failure
from .loop import Loop


trait Callback(Movable):
    """A native package refines this trait with the signature it calls."""

    def end(deinit self, mut loop: Loop) raises Failure:
        """Consumes the function after its last call or when detached."""
        ...
