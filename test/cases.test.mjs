import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { runJoined } from "./support/join.mjs";

// The cases and their runner belong to the repository of the shared compiler.
const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ compiler }, { calledCases, runCalls }] = await Promise.all(["current.mjs", "runner.mjs"].map(load));

// What docs/work.md still adds. The list is empty when the last file is done.
const later = text => text.startsWith("MOJO_UNSUPPORTED ");
const expected = (await readFile(new URL("./pending.txt", import.meta.url), "utf8")).split(/\r?\n/).filter(Boolean);

function emit(program, root, names) {
    const options = api.createOptions(), wanted = new Set(names);
    api.programEntries(program).forEach(({ name }, position) => { if (wanted.has(name)) api.selectEntry(options, position); });
    const { project, diagnostic } = api.emitMojo(program, options);
    return diagnostic === null ? { files: project.files, exports: project.manifest.exports } : { failed: diagnostic.code + " " + diagnostic.message };
}

test("the output of every shared case gives the results of its calls", async context => {
    const runAll = rows => runJoined(rows.map(({ output, calls }) => ({ ...output, calls })));
    const { ran, wrong, waiting } = await runCalls(compiler(api, emit), await calledCases(), { runAll, later });
    context.diagnostic(ran + " cases ran, " + waiting.length + " wait for a file that is not finished");
    assert.deepEqual(wrong, []);
    assert.deepEqual(waiting.sort(), expected);
    assert.ok(ran > 0);
});
