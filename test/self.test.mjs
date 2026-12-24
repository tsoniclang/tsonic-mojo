// The finished command, compiled by itself. It takes a long time and 9 GB, so it runs only with TSONIC_SELF, the folder of the package `node-mojo`.
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { commandPackage } from "../scripts/command-package.mjs";
import { nativeCommand } from "../scripts/native-command.mjs";
import { limited } from "./support/build.mjs";
import { command, folder, placed } from "./support/command.mjs";
import { environment } from "./support/environment.mjs";

const library = process.env.TSONIC_SELF, own = join(folder, "compiler"), finished = join(folder, "finished");
const contents = root => new Map(readdirSync(root, { recursive: true, withFileTypes: true }).filter(row => row.isFile())
    .map(row => join(row.parentPath, row.name)).sort().map(path => [path.slice(root.length), readFileSync(path, "utf8")]));

function same(first, second) {
    assert.deepEqual([...second.keys()], [...first.keys()]);
    for (const [path, text] of first) assert.equal(second.get(path) === text, true, path);
}

test("the compiler that Mojo built gives the same output as the one on Node", { skip: library === undefined }, async () => {
    await commandPackage("mojo", own);
    environment(own, [{ name: "node-mojo", version: "0.1.0", tsonic: library }]);
    await nativeCommand(own, finished, command);
    const first = contents(join(own, "out/mojo"));
    const { code, errors } = limited(join(finished, "bin/tsonic-mojo"), ["build"], { cwd: own });
    assert.equal(code, 0, errors);
    same(first, contents(join(own, "out/mojo")));
});

test("the finished command works where neither `node` nor `npm` can be found", { skip: library === undefined }, () => {
    const at = placed("alone", "test/command/hello", []), empty = join(folder, "empty"), env = { ...process.env, PATH: "/usr/bin:/bin" };
    mkdirSync(empty);
    for (const name of ["node", "npm"]) writeFileSync(join(empty, name), "#!/bin/sh\nexit 99\n", { mode: 0o755 });
    const run = word => limited(join(finished, "bin/tsonic-mojo"), [word], { cwd: at, env: { ...env, PATH: empty + ":" + env.PATH } });
    assert.match(run("--version").out, /^tsonic-mojo \d/);
    for (const word of ["check", "build"]) assert.equal(run(word).code, 0, run(word).errors);
});
