// The shared cases without Mojo, for the work on a file that is not finished. Build `dist` first.
//   node test/support/cases.mjs                 how many cases are emitted, and what the others wait for
//   node test/support/cases.mjs --write         the same, and writes test/pending.txt
//   node test/support/cases.mjs lists/parts     the output of the cases whose names begin so, or why there is none
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as api from "@tsonic/mojo";

const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ build }, { projectOf, readCases }] = await Promise.all(["current.mjs", "read.mjs"].map(load));
const [word] = process.argv.slice(2), start = word === "--write" ? undefined : word;
const waiting = new Map(), waits = (reason, name) => waiting.set(reason, [...waiting.get(reason) ?? [], name]), refused = [];
let emitted = 0;

function emit(content) {
    const { program } = api.checkSource(build(api, projectOf(content)));
    const options = api.createOptions(), wanted = new Set(content.calls.map(row => row.call));
    api.programEntries(program).forEach(({ name }, position) => { if (wanted.has(name)) api.selectEntry(options, position); });
    return api.emitMojo(program, options);
}

for (const { name, content } of await readCases()) {
    if (content.calls === undefined || start !== undefined && !name.startsWith(start)) continue;
    try {
        const { project, diagnostic } = emit(content);
        if (diagnostic !== null) {
            waits(diagnostic.message, name);
            refused.push(name);
        } else emitted += 1;
        if (start !== undefined) console.log(`# ${name}\n` + (diagnostic?.message ?? project.files.map(({ path, text }) => `# ${path}\n${text}`).join("\n")));
    } catch (error) {
        waits("DEFECT " + error.stack.split("\n").slice(0, 4).map(line => line.trim()).join(" < "), name);
    }
}
if (start === undefined) {
    console.log(emitted + " cases are emitted, the others wait:");
    for (const [reason, names] of [...waiting].sort((a, b) => b[1].length - a[1].length)) console.log(String(names.length).padStart(5), reason, "|", names.slice(0, 2).join(", "));
}
if (word === "--write") writeFileSync(fileURLToPath(new URL("../pending.txt", import.meta.url)), refused.sort().map(name => name + "\n").join(""));
