// The finished command, compiled by itself. It takes a long time and 9 GB, so it runs only with TSONIC_SELF=1.
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { commandPackage } from "../scripts/command-package.mjs";
import { nativeCommand } from "../scripts/native-command.mjs";
import { limited } from "./support/build.mjs";
import { command, folder, placed } from "./support/command.mjs";
import { environment } from "./support/environment.mjs";

const skip = process.env.TSONIC_SELF !== "1", own = join(folder, "compiler"), finished = join(folder, "finished");
const contents = root => new Map(readdirSync(root, { recursive: true, withFileTypes: true }).filter(row => row.isFile())
    .map(row => join(row.parentPath, row.name)).sort().map(path => [path.slice(root.length), readFileSync(path, "utf8")]));

function same(first, second) {
    assert.deepEqual([...second.keys()], [...first.keys()]);
    for (const [path, text] of first) assert.equal(second.get(path) === text, true, path);
}

test("the compiler that Mojo built gives the same output as the one on Node", { skip }, async () => {
    await commandPackage("mojo", own);
    environment(own, [{ name: "node", version: "0.1.0", tsonic: "test/platform" }]);
    await nativeCommand(own, finished, command);
    const first = contents(join(own, "out/mojo"));
    const { code, errors } = limited(join(finished, "bin/tsonic-mojo"), ["build"], { cwd: own });
    assert.equal(code, 0, errors);
    same(first, contents(join(own, "out/mojo")));
});

test("the finished command works where neither `node` nor `npm` can be found", { skip }, () => {
    const at = placed("alone", "test/command/hello", []), empty = join(folder, "empty"), env = { ...process.env, PATH: "/usr/bin:/bin" };
    mkdirSync(empty);
    for (const name of ["node", "npm"]) writeFileSync(join(empty, name), "#!/bin/sh\nexit 99\n", { mode: 0o755 });
    const run = word => limited(join(finished, "bin/tsonic-mojo"), [word], { cwd: at, env: { ...env, PATH: empty + ":" + env.PATH } });
    assert.match(run("--version").out, /^tsonic-mojo \d/);
    for (const word of ["check", "build"]) assert.equal(run(word).code, 0, run(word).errors);
});


// The same JavaScript command on the native host, against its own command cases.
test("the JavaScript compiler built by Mojo runs the JavaScript command suite", { skip }, async () => {
    const javascript = fileURLToPath(new URL("..", import.meta.resolve("@tsonic/javascript")));
    const project = join(folder, "javascript"), output = join(folder, "js-install");
    await commandPackage("mojo", project, javascript);
    environment(project, [{ name: "node", version: "0.1.0", tsonic: "test/platform" }]);
    await nativeCommand(project, output, command, javascript);
    const env = { ...process.env, TSONIC_JS_NATIVE: join(output, "bin/tsonic-js") };
    const result = limited(process.execPath, ["--test", "test/command/command-js.test.mjs"], { cwd: javascript, env });
    assert.equal(result.code, 0, result.out + result.errors);
});
