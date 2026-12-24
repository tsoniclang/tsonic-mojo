import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { emittedCases } from "./support/emission.mjs";
import { refusedByMojo, runJoined } from "./support/join.mjs";

// The cases and their runner belong to the repository of the shared compiler.
const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ compiler }, { calledCases, runCalls }] = await Promise.all(["current.mjs", "runner.mjs"].map(load));

function emit(program, root, names) {
    const options = api.createOptions(), wanted = new Set(names);
    api.programEntries(program).forEach(({ name }, position) => { if (wanted.has(name)) api.selectEntry(options, position); });
    const { project, diagnostic } = api.emitMojo(program, options);
    return diagnostic === null ? { files: project.files, exports: project.manifest.exports } : { failed: diagnostic.code + " " + diagnostic.message };
}

test("the output of every shared case gives the results of its calls", async context => {
    const runAll = rows => runJoined(rows.map(({ output, calls }) => ({ ...output, calls })));
    const { ran, wrong } = await runCalls(compiler(api, emit), await calledCases(), { runAll });
    context.diagnostic(ran + " cases ran");
    assert.equal(wrong.length, 0, wrong.map(text => JSON.stringify(text) + ",").join("\n"));
    assert.ok(ran > 0);
});

test("every accepted case has an output, and Mojo accepts those that have no call", async context => {
    const wrong = [], names = [], outputs = [];
    let count = 0;
    for await (const { name, projects, called, linked, failed } of emittedCases()) {
        count += 1;
        if (failed !== undefined) wrong.push(name + ": " + failed);
        else if (!called && !linked) for (const { files, manifest } of projects) {
            names.push(name);
            outputs.push({ files, exports: manifest.exports });
        }
    }
    for (const [position, text] of refusedByMojo(outputs)) wrong.push(names[position] + ": " + text);
    context.diagnostic(count + " cases have an output, and " + outputs.length + " outputs without a call were built");
    assert.equal(wrong.length, 0, wrong.join("\n"));
    assert.ok(count > 0);
});
