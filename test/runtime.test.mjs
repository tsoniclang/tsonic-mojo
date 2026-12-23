import assert from "node:assert/strict";
import { cpSync, readdirSync } from "node:fs";
import test from "node:test";
import { buildMojo, join, limited, scratch } from "./support/build.mjs";

// The options that decide about results are those of the output (src/project/options.ts).
const folder = scratch("runtime"), options = ["-I", folder, "--fp-mode", "contract=off"];
cpSync("src/runtime", join(folder, "tsonic_runtime"), { recursive: true });
cpSync("test/runtime", folder, { recursive: true });

// Each program tests one file and prints how much it checked. It ends with the code 1 after a wrong result.
for (const file of readdirSync("test/runtime").sort()) for (const [level, more] of [["-O3", []], ["-O1", ["--sanitize", "address"]]]) {
    test(file + " " + [level, ...more].join(" "), context => {
        const { code, out, errors } = limited(buildMojo(join(folder, file), [...options, level, ...more]), []);
        context.diagnostic(out.trim());
        assert.equal(code, 0, out + errors.slice(0, 4000));
    });
}
