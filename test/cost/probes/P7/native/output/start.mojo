from std.sys.defines import is_defined
from tsonic_native.app.views.render import paint
from tsonic_native.acme.views.render import paint as paint_2
from tsonic_native.app.`my-views`.render import odd
def main():
    comptime assert is_defined["TSONIC_BUILD"](), "build this program with the options that `tsonic-mojo build` prints"
    print(paint(4), paint_2(4), odd())
