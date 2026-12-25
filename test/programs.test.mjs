import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join as pathOf } from "node:path";
import test from "node:test";
import { buildMojo, join, limited, production, scratch } from "./support/build.mjs";
import { functions } from "./support/natives.mjs";
import { createOptions, emitMojo, selectEntry } from "@tsonic/mojo";
import { checkedProgram, compileFolder } from "./support/program.mjs";

const blocks = pathOf(scratch("blocks"), "blocks.o"), optimized = ["-O3", "-Xlinker", blocks];
assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]).code, 0);

// The folder, the code of the end, and the checkers. `loops` is a library that a program in Mojo uses.
const programs = [
    ["status", 3, ["address"]],
    ["primes", 0, []], ["nulls", 0, []], ["holes", 0, ["address"]], ["lent", 0, ["address"]], ["foreign", 0, ["address"]], ["deep", 0, ["address"]], ["weak", 0, ["address"]], ["mixed", 0, ["address"]], ["closing", 1, ["address"]], ["early", 1, []],
    ["fault", 1, []], ["tasks", 0, ["address", "thread"]], ["latefault", 1, ["address"]], ["stuck", 1, ["address"]],
    ["handler", 1, ["address"]], ["cleanup", 1, ["address"]],
    ["loops", 0, ["address", "thread"]],
];

// The standard output, the error and the code. No block of the heap may be left.
for (const [name, code, checkers] of programs) for (const options of [["-O0"], optimized, ...checkers.map(row => ["-O1", "--sanitize", row])]) {
    test(name + " " + options.filter(part => part !== blocks && part !== "-Xlinker").join(" "), () => {
        const folder = "test/programs/" + name, library = name === "loops", counted = options === optimized;
        const output = compileFolder(folder, { functions, library });
        const source = join(output.folder, library ? "use.mojo" : "start.mojo");
        const program = buildMojo(source, ["-I", output.folder, ...production, ...options]);
        const { code: ended, out, errors } = limited(program, [], counted ? { env: { ...process.env, TSONIC_BLOCKS: "1" } } : {});
        const expected = existsSync(join(folder, "error.txt")) ? readFileSync(join(folder, "error.txt"), "utf8") : "";
        assert.equal(out, readFileSync(join(folder, "expected.txt"), "utf8"));
        assert.equal(errors.split("\n").filter(line => !line.includes("Crashpad")).join("\n"), expected + (counted ? "blocks 0\n" : ""));
        assert.equal(ended, code);
    });
}

test("an output without the options of the build is refused", () => {
    const output = compileFolder("test/programs/fault", { functions });
    assert.deepEqual([...output.manifest.options], production);
    assert.throws(() => buildMojo(join(output.folder, "start.mojo"), ["-I", output.folder]), /Build with the command/);
});

test("a function without a link is refused at its first use", () => {
    const folder = "test/programs/fault", program = checkedProgram(folder, { functions });
    const { project, diagnostic } = emitMojo(program, createOptions());
    assert.equal(project, null);
    assert.equal(diagnostic.code, "MOJO_LINK");
    assert.match(diagnostic.message, /^No link for /);
    const start = readFileSync(pathOf(folder, "main.ts"), "utf8").indexOf("print(");
    assert.deepEqual({ ...diagnostic.site }, { instance: "app", source: "main", start });
});

test("a selection error in the options has no source site", () => {
    const options = createOptions();
    selectEntry(options, 0);
    const { project, diagnostic } = emitMojo(checkedProgram("test/programs/fault", { functions }), options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "MOJO_EXPORT");
    assert.equal(diagnostic.site, null);
});
