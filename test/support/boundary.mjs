// Each program supplies its own transaction and implements the callback trait of this module.
import * as api from "@tsonic/mojo";

const module = "tsonic_program.boundary";
const links = new Map([
    ["reset", ["reset"]],
    ["record", ["record", "Count"]],
    ["notes", ["notes", "Count"]],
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
        const callback = name === "apply" || name === "keep";
        if (callback) api.linkCallback(options, 0, module, "Get");
        api.linkNeeds(options, raises, callback || name === "callKept", state);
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
    var values: List[Int32]

    def __init__(out self):
        self.values = []


def record(mut count: Count, n: Int32):
    count.values.append(n)


def notes(mut count: Count) -> List[Int32]:
    var taken = count.values^
    count.values = []
    return taken^


def drain(mut count: Count) -> Int32:
    var n: Int32 = 0
    for value in notes(count):
        n += value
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
from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop


trait Get(Callback):
    def invoke(self, mut loop: Loop) raises Failure -> Int32:
        ...


def apply[F: Get, //](mut loop: Loop, f: F) raises -> Int32:
    try:
        return f.invoke(loop)
    except failure:
        raise Error(failure.text)
`;

const saved = `
from tsonic_runtime.inbox import Token
from tsonic_runtime.loop import Handler, Timer, waitssender
from tsonic_runtime.task import Pending, Sender


struct Saved(Defaultable, Movable):
    var timer: Optional[Timer]
    var answer: Optional[Token]

    def __init__(out self):
        self.timer = None
        self.answer = None


@fieldwise_init
struct Kept[F: Get](Handler, not Deinitable):
    var f: Self.F
    var answer: Optional[Sender[Int32]]

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        var result = self.f.invoke(loop)
        self.answer.take().send(result)
        return None

    def end(deinit self, mut loop: Loop) raises Failure:
        self.f^.end(loop)


def keep[F: Get, //](mut loop: Loop, mut saved: Saved, var f: F):
    if saved.timer:
        loop.cancel(saved.timer.take())
        loop.leave(saved.answer.take())
    var token = loop.begin(waitssender)
    var answer = Sender[Int32](loop.outside.value().inbox, token)
    saved.answer = token
    saved.timer = loop.call(0, Kept[F](f^, answer^))


def callKept(mut loop: Loop, mut saved: Saved) raises -> Int32:
    if not saved.timer:
        raise Error("No saved callback")
    saved.timer = None
    var pending = Pending[Int32](0, saved.answer.take())
    try:
        return loop.finish(pending^, "callKept")
    except failure:
        raise Error(failure.text)
`;

export function boundaryFiles(files, used) {
    if (used.size === 0) return files;
    let text = ordinary;
    if (used.has("boundary#reset")) text += reset;
    const retained = used.has("boundary#keep") || used.has("boundary#callKept");
    if (retained || used.has("boundary#apply")) text += invoke;
    if (retained) text += saved;
    return [...files, { path: "tsonic_program/boundary.mojo", text }];
}
