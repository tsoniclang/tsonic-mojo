import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { runJoined } from "./support/join.mjs";

// The cases of the shared compiler belong to its repository.
const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ build }, { compareCalls }, { projectOf, readCases }] = await Promise.all(["current.mjs", "compare.mjs", "read.mjs"].map(load));

// What a later slice of docs/design/work.md adds. This list is empty when the last one is done.
const later = / that is not written yet$|^A float as a text is not written yet$/;
const expected = (await readFile(new URL("./pending.txt", import.meta.url), "utf8")).split(/\r?\n/).filter(Boolean);

function compile(content) {
    const { program } = api.checkSource(build(api, projectOf(content)));
    const options = api.createOptions(), wanted = new Set(content.calls.map(row => row.call));
    api.programEntries(program).forEach(({ name }, position) => { if (wanted.has(name)) api.selectEntry(options, position); });
    const { project, diagnostic } = api.emitMojo(program, options);
    if (diagnostic !== null) throw new Error(diagnostic.code + " " + diagnostic.message);
    return { files: project.files, exports: project.exports, calls: content.calls };
}

test("the output of every shared case gives the results of its calls", async context => {
    const outputs = [], wrong = [], blocked = [], seen = new Set();
    for (const { name, content } of await readCases()) {
        assert.ok(!seen.has(name), "duplicate case " + name);
        seen.add(name);
        if (content.calls === undefined) continue;
        try {
            outputs.push({ name, ...compile(content) });
        } catch (error) {
            if (later.test(error.message)) blocked.push(name);
            else wrong.push(name + " " + error.stack);
        }
    }
    runJoined(outputs).forEach((found, i) => wrong.push(...compareCalls(outputs[i].calls, found).map(text => outputs[i].name + " " + text)));
    context.diagnostic(outputs.length + " cases ran, " + blocked.length + " need a later slice");
    assert.deepEqual(wrong, []);
    assert.deepEqual(blocked.sort(), expected);
    assert.ok(outputs.length > 0);
});
