import assert from "node:assert/strict";
import { cpSync, readdirSync } from "node:fs";
import test from "node:test";
import { buildMojo, join, limited, scratch } from "./support/build.mjs";
import { writePatterns } from "./support/patterns.mjs";

// The options that decide about results are those of the output (src/project/options.ts).
const folder = scratch("runtime"), options = ["-I", folder, "--fp-mode", "contract=off"];
cpSync("dist/mojo/tsonic_runtime", join(folder, "tsonic_runtime"), { recursive: true });
cpSync("test/runtime", folder, { recursive: true });

// The engine of patterns against Node. A version of Node with other tables of Unicode cannot tell what is right.
const rows = join(folder, "patterns"), inputs = { "pattern.mojo": [rows] };
test("the rows for patterns", context => {
    if (writePatterns(rows, 60000) === null) context.skip("needs a version of Node with Unicode 17.0");
});

// Those that start threads.
const threaded = ["loop.mojo", "shared.mojo"];

// Each program tests one file and prints how much it checked. It ends with the code 1 after a wrong result.
for (const file of readdirSync("test/runtime").sort()) for (const [level, more] of [["-O3", []], ["-O1", ["--sanitize", "address"]], ["-O1", ["--sanitize", "thread"]]]) {
    if (more[1] === "thread" && !threaded.includes(file)) continue;
    test(file + " " + [level, ...more].join(" "), context => {
        const { code, out, errors } = limited(buildMojo(join(folder, file), [...options, level, ...more]), inputs[file] ?? []);
        context.diagnostic(out.trim());
        assert.equal(code, 0, out + errors.slice(0, 4000));
    });
}
