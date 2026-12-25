import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { checkMojo } from "./architecture/functions.mjs";
import { listing, rules } from "./architecture/rules.ts";

// The rules are those of the frontend. The installed `@tsonic/host` is a link to its checkout.
const shared = name => import(new URL("../test/architecture/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ checkStructure, checkFunctions, inspect }, { unused }] = await Promise.all(["rules.ts", "unused.ts"].map(shared));

const folders = ["src", "libraries", "compiler", "platform", "scripts", "command", "test"];

async function filesOf(folder) {
    if (!existsSync(folder)) return [];
    const rows = await readdir(folder, { recursive: true, withFileTypes: true });
    return rows.filter(row => row.isFile()).map(row => (row.parentPath + "/" + row.name).replaceAll("\\", "/"));
}

// The name that a section has in a link.
function anchor(title) { return title.trim().toLowerCase().replace(/[^\w\- ]/g, "").replaceAll(" ", "-"); }

function countLines(text) {
    if (text === "") return 0;
    const breaks = text.split("\n").length - 1;
    return breaks + (text.endsWith("\n") ? 0 : 1);
}

test("a folder imports only from earlier ones, and nothing is declared without a use", async () => {
    const files = new Map();
    for (const path of await filesOf("src")) if (path.endsWith(".ts")) files.set(path.slice(4), await readFile(path, "utf8"));
    checkStructure(rules, files);
    assert.deepEqual(unused(files), []);
});

test("the rules refuse a later folder and a stage of the frontend that a program does not refer to", () => {
    const from = path => `import type { A } from "${path}";`;
    inspect(rules, "emit/a.ts", from("../selection/links.js") + from("@core/bodies/body"));
    for (const [file, path] of [["selection/a.ts", "../emit/body.js"], ["printer/a.ts", "../emit/slots/operand.js"], ["printer/a.ts", "../layout/layout.js"],
        ["tree/a.ts", "@core/bodies/body"], ["emit/a.ts", "@typing/check"], ["emit/a.ts", "@names/resolution/scopes"]]) {
        assert.throws(() => inspect(rules, file, from(path)), /imports/);
    }
});

test("the files are the ones in the design", async () => {
    const { written, planned, open } = listing(await readFile("docs/design/lld/01-output.md", "utf8"));
    const files = (await Promise.all(folders.map(filesOf))).flat();
    const listed = new Set(written);
    assert.deepEqual(files.filter(file => !listed.has(file) && !open.some(folder => file.startsWith(folder))), [], "not in the design, or still marked as not written");
    assert.deepEqual(written.filter(file => !files.includes(file)), [], "in the design, but there is no such file");
    assert.equal(new Set([...written, ...planned]).size, written.length + planned.length);
});

test("every link of the designs leads somewhere", async () => {
    const pages = ["README.md", ...(await filesOf("docs")).filter(path => path.endsWith(".md"))];
    const titles = new Map();
    for (const page of pages) titles.set(page, new Set([...(await readFile(page, "utf8")).matchAll(/^#+ (.*)$/gm)].map(([, title]) => anchor(title))));
    const wrong = [];
    for (const page of pages) for (const [, link] of (await readFile(page, "utf8")).matchAll(/\]\(([^)\s]*(?:\.md|#)[^)\s]*)\)/g)) {
        if (link.startsWith("https:")) continue;
        const [path, title] = link.split("#"), target = path === "" ? page : join(dirname(page), path);
        if (!titles.has(target) || (title !== undefined && !titles.get(target).has(title))) wrong.push(`${page}: ${link}`);
    }
    assert.deepEqual(wrong, []);
    for (const page of pages) assert.ok(countLines(await readFile(page, "utf8")) <= 600, page);
});

test("at most twenty files per folder and five inputs and sixty lines per function", async () => {
    const counts = new Map();
    for (const file of (await Promise.all(folders.map(filesOf))).flat()) {
        const folder = dirname(file);
        counts.set(folder, (counts.get(folder) ?? 0) + 1);
        if (/\.(mjs|ts|js)$/.test(file)) checkFunctions(file, await readFile(file, "utf8"));
        if (file.endsWith(".mojo")) checkMojo(file, await readFile(file, "utf8"));
    }
    for (const [folder, count] of counts) assert.ok(count <= 20, folder + " has " + count + " files");
    const args = "mut self, a: Tuple[Int, Int], b: Int, c: Int, d: Int, e: Int";
    checkMojo("a", "def f[T: Movable, //](\n    " + args + "\n): pass");
    assert.throws(() => checkMojo("a", "def f(" + args + ", g: Int): pass"), /6 inputs/);
    assert.throws(() => checkMojo("a", "def f():\n" + "    pass\n".repeat(60)), /61 lines/);
});

test("no authored file is longer than 600 lines", async () => {
    const over = [];
    for (const path of (await Promise.all(folders.map(filesOf))).flat()) {
        if (!/\.(ts|mjs|js|mojo|c)$/.test(path)) continue;
        const lines = countLines(await readFile(path, "utf8"));
        if (lines > 600) over.push(`${path}: ${lines}`);
    }
    assert.deepEqual(over, [], "files over 600 lines");
});

test("the tables of Unicode are the ones that the script writes", async () => {
    const { file, source } = await import("../scripts/unicode.mjs");
    assert.equal(await readFile(file, "utf8") === source(), true, "run node scripts/unicode.mjs");
});

// The rules G1 and G7 of LLD 03, section 5.
test("only the owners of loans make them, and no output casts one", async () => {
    const lending = [];
    for (const path of (await filesOf("src/emit")).filter(path => path.endsWith(".ts"))) {
        if (/runtimeLend(mut|state)?\b/.test(await readFile(path, "utf8"))) lending.push(path);
    }
    assert.deepEqual(lending.sort(), ["adapters/apply", "frame/frame", "operations/call", "slots/operand", "values/shared"].map(name => `src/emit/${name}.ts`));
    assert.doesNotMatch(await readFile("src/tree/intrinsic.ts", "utf8"), /cast|Untracked/);
});

test("the installed runtime contains every module imported by the catalog and runtime", async () => {
    const folder = "dist/mojo/tsonic_runtime";
    const names = new Set((await filesOf(folder)).map(path => path.slice(folder.length + 1)));
    const modules = await readFile("src/runtime/files.ts", "utf8");
    for (const [, name] of modules.matchAll(/"tsonic_runtime\.(\w+)"/g)) assert.ok(names.has(name + ".mojo"), name);
    for (const file of names) {
        const text = await readFile(folder + "/" + file, "utf8");
        for (const [, name] of text.matchAll(/^\s*from \.(\w+) import/gm)) assert.ok(names.has(name + ".mojo"), file + " imports " + name);
    }
});
