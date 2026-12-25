import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { emittedCases, projectsOf } from "./support/emission.mjs";
import { refusedByMojo, runJoined } from "./support/join.mjs";
import { signatures } from "./support/signatures.mjs";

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

// Builds the outputs of all rows { name, projects }, and gives for each failure a line of text.
function refusals(rows) {
    const outputs = rows.flatMap(({ name, projects }) => projects.map(({ files, manifest }) => ({ name, files, exports: manifest.exports })));
    return { count: outputs.length, wrong: [...refusedByMojo(outputs)].map(([position, text]) => outputs[position].name + ": " + text) };
}

test("every accepted case with an entry has an output, and Mojo accepts those that nobody calls", async context => {
    const wrong = [], rows = [], counts = { emitted: 0, "without an entry": 0, "with links that stand in": 0 };
    for await (const { name, projects, called, linked, failed } of emittedCases()) {
        if (failed !== undefined) { wrong.push(name + ": " + failed); continue; }
        counts[projects.length === 0 ? "without an entry" : linked ? "with links that stand in" : "emitted"] += 1;
        if (!called && !linked) rows.push({ name, projects });
    }
    const built = refusals(rows);
    context.diagnostic(Object.entries(counts).map(([name, count]) => count + " " + name).join(", ") + ", " + built.count + " outputs without a call built");
    assert.equal([...wrong, ...built.wrong].length, 0, [...wrong, ...built.wrong].join("\n"));
    assert.ok(built.count > 0);
});

test("Mojo accepts each kind of type in each place of a signature", context => {
    const { count, wrong } = refusals(signatures.map(({ name, source }) => ({ name, ...projectsOf({ source, library: true }) })));
    context.diagnostic(count + " libraries built");
    assert.equal(wrong.length, 0, wrong.join("\n"));
});
