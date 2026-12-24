// The shared cases without Mojo, for work on the backend. Build `dist` first.
//   node test/support/cases.mjs                 how many cases are emitted, and why others are not
//   node test/support/cases.mjs lists/parts     the output of the cases whose names begin so, or why there is none
import * as api from "@tsonic/mojo";

const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ build }, { projectOf, readCases }] = await Promise.all(["current.mjs", "read.mjs"].map(load));
const [start] = process.argv.slice(2);
const waiting = new Map(), waits = (reason, name) => waiting.set(reason, [...waiting.get(reason) ?? [], name]);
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
        if (diagnostic !== null) waits(diagnostic.message, name);
        else emitted += 1;
        if (start !== undefined) console.log(`# ${name}\n` + (diagnostic?.message ?? project.files.map(({ path, text }) => `# ${path}\n${text}`).join("\n")));
    } catch (error) {
        waits("DEFECT " + error.stack.split("\n").slice(0, 4).map(line => line.trim()).join(" < "), name);
    }
}
if (start === undefined) {
    console.log(emitted + " cases are emitted");
    for (const [reason, names] of [...waiting].sort((a, b) => b[1].length - a[1].length)) console.log(String(names.length).padStart(5), reason, "|", names.slice(0, 2).join(", "));
}
