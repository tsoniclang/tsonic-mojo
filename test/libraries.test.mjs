// Descriptions of Mojo packages: every form, what is left out, and the functions of `libraries/standard` at their limits.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { contentOf } from "../libraries/tool.mjs";
import { builtBy, placed, run } from "./support/command.mjs";

const acme = { name: "acme", version: "1.4.2", mojo: "test/libraries/acme" };

// The third build belongs to a user who removes the checks of Mojo. The list has to hold there too.
for (const options of [["-O0"], ["-O3"], ["-O3", "-D", "ASSERT=none"]]) test("each form, errors with their text, and the standard list with " + options.join(" "), () => {
    const { code, errors } = builtBy(placed("forms" + options.join(""), "test/libraries/forms", [acme]), options);
    assert.equal(code, 0, errors);
});

function findings(name, text) {
    const at = placed(name, "test/libraries/forms", [acme]);
    writeFileSync(join(at, "src/main.ts"), text);
    const { code, errors } = run(at, "check");
    assert.equal(code, 1, errors);
    return errors;
}

test("a call that nobody states to be safe needs `unsafe`", () => {
    const text = findings("condition", 'import { flip } from "acme.numbers";\nexport function main(): void { flip(true); }\n');
    assert.match(text, /UNSAFE01/);
});

test("what is left out has its reason", () => {
    for (const [name, call, reason] of [["many", "many(1)", /any number of inputs/], ["called", "called(1)", /type parameters|no form/], ["Box", "Box()", /it is a struct/]]) {
        assert.match(findings("without " + name, `import { ${name} } from "acme.numbers";\nexport function main(): void { ${call}; }\n`), reason);
    }
});

// The reader takes every function of Mojo's own library: each one has a declaration that the frontend accepts, or is left out.
test("the frontend accepts every declaration of `std`", () => {
    const at = placed("std", "test/libraries/forms", []);
    const modules = { "std.math": ["exp", "sqrt", "gcd", "floor", "fma", "copysign", "align_up", "iota", "mulhi", "mulwide", "factorial"], "std.time": ["sleep", "monotonic", "perf_counter_ns"],
        "std.os": ["getenv", "setenv", "getuid", "listdir", "remove"], "std.collections.string": ["chr", "ord", "ascii", "atol", "atof"], "std.random": ["seed", "random_ui64", "random_float64"],
        "std.bit": ["pop_count", "bit_reverse", "count_leading_zeros"], "std.base64": ["b64encode", "b64decode"], "std.tempfile": ["gettempdir", "mkdtemp"] };
    const lines = Object.entries(modules).map(([module, names]) => `import { ${names.join(", ")} } from "${module}";\n`);
    writeFileSync(join(at, "src/main.ts"), lines.join("") + 'export function main(): void { unsafe(() => sleep(0.0)); unsafe(() => gcd(4, 6)); }\n');
    const { errors } = run(at, "check");
    // A name that is left out is a finding at its import. Nothing else may be wrong.
    const wrong = errors.split("\n").filter(line => line !== "" && !line.includes("LINK") && !line.startsWith("  "));
    assert.deepEqual(wrong, []);
});

test("the manifest lists each described package once with its content", () => {
    const at = placed("identities", "test/libraries/forms", [acme]);
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
    const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
    const lib = join(at, ".pixi/envs/default/lib/mojo");
    assert.deepEqual(manifest.packages, [
        { name: "acme", version: "1.4.2", content: contentOf(join(lib, "acme")) },
        { name: "std", version: "1.3.0", content: contentOf(join(lib, "std.mojoc")) },
    ]);
    assert.match(manifest.program, /^tsonic-mojo \d+\.\d+\.\d+/);
});

test("a native write is visible when the call fails", () => {
    const at = placed("write-on-failure", "test/libraries/forms", [acme]);
    writeFileSync(join(at, ".pixi/envs/default/lib/mojo/acme/change.mojo"), [
        "def change(mut text: String) raises:",
        '    text += "!"',
        '    raise Error("changed")',
    ].join("\n"));
    writeFileSync(join(at, "src/main.ts"), [
        'import { change } from "acme.change";',
        'export function main(): void {',
        '    let value = "first";',
        '    try { unsafe(() => change(value)); }',
        '    catch (e) { if (e.message === "changed" && value === "first!") return; }',
        '    throw new Error(value);',
        '}',
    ].join("\n"));
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});
