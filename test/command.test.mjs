// The command as `tsonic-js` builds it: small packages are checked and built, and the line that it prints builds the program.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { commandPackage } from "../scripts/command-package.mjs";
import { limited, scratch } from "./support/build.mjs";

const compiler = fileURLToPath(new URL("dist/command/start.mjs", new URL("..", import.meta.resolve("@tsonic/javascript"))));
const folder = scratch("command"), own = join(folder, "package"), start = join(own, "out/js/start.mjs");
await commandPackage(own);
const made = limited(process.execPath, [compiler, "build"], { cwd: own });
if (made.code !== 0) throw new Error(made.errors.slice(0, 4000));

const run = (at, ...words) => limited(process.execPath, [start, ...words], { cwd: at });

test("the version", () => {
    const { version } = JSON.parse(readFileSync("package.json", "utf8"));
    assert.equal(run(folder, "--version").out, `tsonic-mojo ${version}\n`);
});

test("a package is checked, built, and the printed line builds its program", () => {
    const at = join(folder, "hello");
    cpSync("test/command/hello", at, { recursive: true });
    assert.equal(run(at, "check").code, 0);
    assert.equal(existsSync(join(at, "out")), false);
    const { code, out, errors } = run(at, "build");
    assert.equal(code, 0, errors);
    const line = out.split("\n").find(text => text.startsWith("mojo build "));
    const words = line.split(" ").slice(1);
    const built = limited(process.env.TSONIC_MOJO ?? "mojo", words, { cwd: at });
    assert.equal(built.code, 0, built.errors);
    assert.equal(limited(join(at, "app"), []).code, 0);
    const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
    assert.equal(manifest.start, "start.mojo");
    assert.ok(manifest.files.includes("start.mojo"));
});

test("a new package has the files of Mojo", () => {
    const at = join(folder, "new");
    mkdirSync(at);
    const { code, errors } = run(at, "new");
    assert.equal(code, 0, errors);
    for (const name of ["pixi.toml", "tsconfig.json", "tsonic.json", "src/main.ts"]) assert.ok(existsSync(join(at, name)), name);
});

test("a name of a package of Mojo and a native file get a finding", () => {
    const at = join(folder, "later");
    mkdirSync(join(at, "src"), { recursive: true });
    writeFileSync(join(at, "tsonic.json"), '{ "main": "src/main.ts", "targets": ["mojo"] }\n');
    writeFileSync(join(at, "src/main.ts"), 'import { pad } from "acme.text";\nexport function main(): void { pad("a"); }\n');
    const { code, errors } = run(at, "check");
    assert.equal(code, 1);
    assert.match(errors, /acme\.text/);
});

for (const title of [
    "a native file implements a declaration, and a difference between both is found by `check`",
    "a package that only the application depends on cannot be imported by an installed one",
    "another version of Mojo is refused with both versions",
    "`new` leaves a `pixi.toml` alone that is there",
    "the finished command works where neither `node` nor `npm` can be found",
    "the compiler that Mojo built gives the same output as the one on Node",
]) test.todo(title);
