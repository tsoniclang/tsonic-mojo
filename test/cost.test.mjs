import assert from "node:assert/strict";
import { join as pathOf } from "node:path";
import test from "node:test";
import { buildMojo, join, limited, scratch } from "./support/build.mjs";
import { compileFolder, write } from "./support/program.mjs";

const rounds = 15;

// The functions of a folder with their inputs, and the largest ratio of our time to that of Mojo written by hand. `text`
// is an input that both programs have as a text.
const groups = {
    basics: [
        ["chains", ["300000"], 1.1], ["calls", ["34"], 1.1], ["divisions", ["30000000", "3"], 1.1],
        ["series", ["30000000"], 1.1], ["texts", ["300000", "text"], 1.1],
    ],
};

function measurement(functions) {
    const names = functions.map(([name]) => name);
    const part = (name, inputs, whose, callee) => `
    best = UInt.max
    for _ in range(${rounds}):
        var before = external_call["tsonic_blocks_made", Int]()
        var start = perf_counter_ns()
        var result = ${callee}(${inputs.map(input => input === "text" ? "text" : "Int32(external_call[\"tsonic_unknown\", Int](" + input + "))").join(", ")})
        best = min(best, UInt(perf_counter_ns() - start))
        shown = String(external_call["tsonic_blocks_made", Int]() - before, " ", result)
    print("${name} ${whose}", best, shown)
`;
    return `from std.ffi import external_call
from std.time import perf_counter_ns
from tsonic_runtime.failure import Failure
from hand import ${names.map(name => name + " as hand_" + name).join(", ")}
from tsonic_program.app.main import ${names.join(", ")}


def run() raises Failure:
    var text = String("a name of some length")
    var best: UInt
    var shown = String("")
${functions.map(([name, inputs]) => part(name, inputs, "ours", name) + part(name, inputs, "hand", "hand_" + name)).join("")}

def main() raises:
    try:
        run()
    except failure:
        raise Error(failure.text)
`;
}

for (const [group, functions] of Object.entries(groups)) test("the cost of " + group + " against Mojo written by hand", context => {
    const output = compileFolder("test/cost/" + group, { library: true }), blocks = pathOf(scratch("blocks"), "blocks.o");
    assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]).code, 0);
    write(output.folder, "measure.mojo", measurement(functions));
    const program = buildMojo(join(output.folder, "measure.mojo"), ["-I", output.folder, "--fp-mode", "contract=off", "-D", "TSONIC_BUILD", "-Xlinker", blocks]);
    const { code, out, errors } = limited(program, []);
    assert.equal(code, 0, out + errors);
    const found = new Map(out.trim().split("\n").map(line => line.split(" ")).map(([name, whose, time, made, result]) => [name + " " + whose, { time: Number(time), made: Number(made), result }]));
    const slow = [];
    for (const [name, , limit] of functions) {
        const ours = found.get(name + " ours"), hand = found.get(name + " hand"), ratio = ours.time / hand.time;
        context.diagnostic(name + ": " + (ours.time / 1e6).toFixed(2) + " ms against " + (hand.time / 1e6).toFixed(2) + " ms, " + ratio.toFixed(2) + "; blocks " + ours.made + " against " + hand.made);
        assert.equal(ours.result, hand.result, name);
        if (ratio > limit || ours.made > hand.made) slow.push(name + " " + ratio.toFixed(2) + " " + ours.made + "/" + hand.made);
    }
    assert.deepEqual(slow, []);
});
