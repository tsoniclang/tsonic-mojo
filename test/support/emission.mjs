// The outputs of shared cases without Mojo.
import * as api from "@tsonic/mojo";
import { linkTurn, turn } from "./adapter.mjs";
import { linkBoundary, boundaryFiles } from "./boundary.mjs";
import { targetFiles } from "./target.mjs";
import { withoutEntry } from "./entries.mjs";

const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ build, outcomeOf }, { projectOf, readCases }] = await Promise.all(["current.mjs", "read.mjs"].map(load));

// Links with invented names for the functions and classes without a body.
function linkAll(options, program) {
    const used = linkBoundary(program, options), linked = new Set(used);
    for (const { id, fails } of api.externals(program)) {
        if (linked.has(id)) continue;
        linked.add(id);
        if (id === turn) { linkTurn(options); continue; }
        const names = id.split("#").at(-1).split("."), name = names.pop(), module = "native";
        api.linkFunction(options, id, module, names.join("_"), name === "new" ? "__init__" : name);
        api.linkNeeds(options, fails, false, "");
    }
    for (const { id, name } of api.externalClasses(program)) if (!used.has(id)) api.linkClass(options, id, "native", name);
    return used;
}

function emitted(program, positions) {
    const options = api.createOptions();
    for (const position of positions) api.selectEntry(options, position);
    const used = linkAll(options, program);
    const { project, diagnostic } = api.emitMojo(program, options);
    if (diagnostic !== null) return { diagnostic };
    return { project: { ...project, files: boundaryFiles(project.files, used) }, diagnostic };
}

// A library has an entry, or none, as the case expects: `accepted` is the list of what it exports, or `true` if the case does not say it.
function checkEntries(program, { name, accepted }) {
    const none = api.programEntries(program).length === 0, expected = Array.isArray(accepted) ? accepted.length === 0 : withoutEntry.has(name);
    if (none !== expected) throw new Error(none ? "The entries of the library are lost" : "The library has an entry that the case does not expect");
    if (none && emitted(program, []).diagnostic?.code !== "MOJO_EXPORT") throw new Error("A library without an entry is not refused");
}

// The projects of an accepted case. A target refuses two functions with one name in one output, so the second one has an output of
// its own.
export function projectsOf(content) {
    const result = api.checkSource(build(api, targetFiles(projectOf(content)))), { program } = result;
    if (program === null) throw new Error("The case is refused: " + JSON.stringify(outcomeOf(api, result).refused.map(row => [row.code, row.reason])));
    const rounds = [], seen = new Map();
    api.programEntries(program).forEach(({ name }, position) => {
        if (!content.library) return;
        const round = seen.get(name) ?? 0;
        seen.set(name, round + 1);
        (rounds[round] ??= []).push(position);
    });
    // An application has its `main`.
    if (!content.library) rounds.push([]);
    else checkEntries(program, content);
    const projects = rounds.map(positions => {
        const { project, diagnostic } = emitted(program, positions);
        if (diagnostic !== null) throw new Error(diagnostic.code + " " + diagnostic.message);
        return project;
    });
    const outside = [...api.externals(program), ...api.externalClasses(program)];
    return { projects, linked: outside.some(({ id }) => id !== turn && !id.startsWith("boundary#")) };
}

// Every accepted case whose name begins so: { name, projects, called, linked } or { name, failed }. There are no projects for a library
// without an entry. `called` says whether the case has calls, and `linked` whether it needs a native file.
export async function* emittedCases(start = "") {
    for (const { name, content } of await readCases()) {
        if (content.accepted === undefined || !name.startsWith(start)) continue;
        try {
            const { projects, linked } = projectsOf({ ...content, name });
            yield { name, projects, linked, called: content.calls !== undefined };
        } catch (error) {
            yield { name, failed: error.stack.split("\n").slice(0, 4).map(line => line.trim()).join(" < ") };
        }
    }
}
