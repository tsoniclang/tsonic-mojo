// The outputs of shared cases without Mojo.
import * as api from "@tsonic/mojo";

const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ build, outcomeOf }, { projectOf, readCases }] = await Promise.all(["current.mjs", "read.mjs"].map(load));

// Links with invented names for the functions and classes without a body.
function linkAll(options, program) {
    const linked = new Set();
    for (const { id, fails } of api.externals(program)) {
        if (linked.has(id)) continue;
        linked.add(id);
        const names = id.split("#").at(-1).split("."), name = names.pop(), module = "native";
        api.linkFunction(options, id, module, names.join("_"), name === "new" ? "__init__" : name);
        api.linkNeeds(options, fails, false, "");
    }
    for (const { id, name } of api.externalClasses(program)) api.linkClass(options, id, "native", name);
}

function emitted(program, positions) {
    const options = api.createOptions();
    for (const position of positions) api.selectEntry(options, position);
    linkAll(options, program);
    return api.emitMojo(program, options);
}

// A library has no entry if its main modules export no function, or only functions with type parameters. The sources say that here,
// so that an entry that got lost is seen.
function withoutEntry(program, project) {
    const main = project.modules.filter(row => project.roots.some(([instance, module]) => row.instance === instance && row.module === module));
    if (main.some(({ text }) => /\bexport\s+(?:async\s+)?function\s*\*?\s*[\w$]+\s*\(/.test(text))) throw new Error("An exported function is no entry");
    if (emitted(program, []).diagnostic?.code !== "MOJO_EXPORT") throw new Error("A library without an entry is not refused");
}

// The projects of an accepted case. A target refuses two functions with one name in one output, so the second one has an output of
// its own.
export function projectsOf(content) {
    const source = projectOf(content), result = api.checkSource(build(api, source)), { program } = result;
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
    if (rounds.length === 0) withoutEntry(program, source);
    const projects = rounds.map(positions => {
        const { project, diagnostic } = emitted(program, positions);
        if (diagnostic !== null) throw new Error(diagnostic.code + " " + diagnostic.message);
        return project;
    });
    return { projects, linked: [...api.externals(program), ...api.externalClasses(program)].length !== 0 };
}

// Every accepted case whose name begins so: { name, projects, called, linked } or { name, failed }. There are no projects for a library
// without an entry. `called` says whether the case has calls, and `linked` whether it needs a native file.
export async function* emittedCases(start = "") {
    for (const { name, content } of await readCases()) {
        if (content.accepted === undefined || !name.startsWith(start)) continue;
        try {
            const { projects, linked } = projectsOf(content);
            yield { name, projects, linked, called: content.calls !== undefined };
        } catch (error) {
            yield { name, failed: error.stack.split("\n").slice(0, 4).map(line => line.trim()).join(" < ") };
        }
    }
}
