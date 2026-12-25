// Per program because the transaction and the callback have the types of this output.
import * as api from "@tsonic/mojo";

const module = "tsonic_program.boundary";
const links = new Map([
    ["reset", ["reset"]],
    ["record", ["record", "Count"]],
    ["drain", ["drain", "Count"]],
    ["failClose", ["failClose", "Count", true]],
    ["abs(int32)", ["magnitude"]],
    ["abs(boolean)", ["truth"]],
    ["apply", ["apply", "", true]],
    ["keep", ["keep", "Saved"]],
    ["callKept", ["callKept", "Saved", true]],
    ["B.constructor", ["__init__", "", false, "B"]],
    ["B.value", ["value", "", false, "B"]],
]);

// Return the operations that need this module. Other links belong to the caller.
export function linkBoundary(program, options) {
    const used = new Set();
    for (const { id } of api.externals(program)) {
        if (!id.startsWith("boundary#") || used.has(id)) continue;
        const [name, state = "", raises = false, owner = ""] = links.get(id.slice("boundary#".length));
        api.linkFunction(options, id, module, owner, name);
        api.linkNeeds(options, raises, false, state);
        used.add(id);
    }
    for (const { id, name } of api.externalClasses(program)) {
        if (id !== "boundary#B") continue;
        api.linkClass(options, id, module, name);
        used.add(id);
    }
    return used;
}

const ordinary = `
struct Count(Defaultable, Movable):
    var total: Int32

    def __init__(out self):
        self.total = 0


def record(mut count: Count, n: Int32):
    count.total += n


def drain(mut count: Count) -> Int32:
    var n = count.total
    count.total = 0
    return n


def failClose(mut count: Count) raises:
    record(count, 1)
    raise Error("close")


def magnitude(n: Int32) -> Int32:
    return abs(n)


def truth(flag: Bool) -> Bool:
    return flag


@fieldwise_init
struct B(ImplicitlyCopyable, Movable):
    var n: Int32

    def value(self) -> Int32:
        return self.n
`;

const reset = `
from tsonic_program.app.boundary import Tx


def reset(mut tx: Tx):
    tx.id += 1
`;

const invoke = `
def apply(f: Callback) raises -> Int32:
    try:
        return f.call()
    except failure:
        raise Error(failure.text)
`;

const saved = `
from tsonic_runtime.frame import Keep
from tsonic_runtime.place import Planned


def discard[T: Planned](var f: T) raises T.Error:
    f^.release()


def discard[T: Movable](f: T) where not conforms_to(T, Planned):
    pass


struct Stored[origin_r: ImmOrigin](Defaultable, Movable):
    var slot: Keep[Closure[Self.origin_r]]

    def __init__(out self):
        self.slot = Keep[Closure[Self.origin_r]]()

    def __deinit__(deinit self):
        if self.slot.there:
            discard(self.slot.take())


comptime Saved = Stored[ImmUnsafeAnyOrigin]


def keep(mut saved: Saved, f: Callback):
    if saved.slot.there:
        discard(saved.slot.take())
    saved.slot.fill(f)


def callKept(mut saved: Saved) raises -> Int32:
    if not saved.slot.there:
        raise Error("No saved callback")
    var f = saved.slot.take()
    try:
        return apply(f)
    finally:
        discard(f)
`;

// Use the type of () => int32, whose number belongs to this particular program.
function callback(files) {
    const types = files.find(file => file.path === "tsonic_types.mojo").text;
    const matches = types.split(/^struct /m).filter(body => /^Function_\d+\[/.test(body) && body.includes("    def call(self) raises Failure -> Int32:"));
    if (matches.length !== 1) throw new Error("Expected one type of a callback from the boundary module");
    const name = matches[0].split("[")[0];
    return "from tsonic_types import " + name + " as Closure\ncomptime Callback = Closure[ImmUnsafeAnyOrigin]\n" + invoke;
}

export function boundaryFiles(files, used) {
    if (used.size === 0) return files;
    let text = ordinary;
    if (used.has("boundary#reset")) text += reset;
    const retained = used.has("boundary#keep") || used.has("boundary#callKept");
    if (retained || used.has("boundary#apply")) text += callback(files);
    if (retained) text += saved;
    return [...files, { path: "tsonic_program/boundary.mojo", text }];
}
