import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildMojo, join, limited } from "./support/build.mjs";
import { compileFolder } from "./support/program.mjs";

const print = {
    module: "console", id: "console#print", name: "print", link: ["console", "line"],
    facts: { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [{ escapes: "no", keeps: false }] },
};

// The code of the end, the standard output and the error of each program.
for (const [name, code] of [["primes", 0], ["fault", 1]]) for (const level of ["-O0", "-O3"]) {
    test(name + " " + level, () => {
        const folder = "test/programs/" + name, output = compileFolder(folder, { functions: [print] });
        const program = buildMojo(join(output.folder, "start.mojo"), ["-I", output.folder, "--fp-mode", "contract=off", "-D", "TSONIC_BUILD", level]);
        const { code: ended, out, errors } = limited(program, []);
        assert.equal(out, readFileSync(join(folder, "expected.txt"), "utf8"));
        assert.equal(errors.split("\n").filter(line => !line.includes("Crashpad")).join("\n"), code === 0 ? "" : readFileSync(join(folder, "error.txt"), "utf8"));
        assert.equal(ended, code);
    });
}

test("an output without the options of the build is refused", () => {
    const output = compileFolder("test/programs/fault", { functions: [print] });
    assert.throws(() => buildMojo(join(output.folder, "start.mojo"), ["-I", output.folder]), /Build with the options/);
});

test("a function without a link is refused at its first use", () => {
    assert.throws(() => compileFolder("test/programs/fault", { functions: [{ ...print, link: null }] }));
});
