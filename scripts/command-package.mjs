// The command `tsonic-mojo` as one package that a command of Tsonic can check and build: the frontend, the command, the reader of
// packages and this backend. Until this backend can compile it, `tsonic-js` does that:
//   node scripts/command-package.mjs NEW_DIRECTORY
//   cd NEW_DIRECTORY && tsonic-js build && node out/js/start.mjs --version
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portable } from "@tsonic/host/build";
import { targetSources } from "./target-sources.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
// The functions on text and bytes of the compiler that is built.
const platform = join(root, "dist/compiler/platform.mjs");
const shared = join(fileURLToPath(import.meta.resolve("@tsonic/host/build")), "../../command"), slashed = path => path.split(sep).join("/");

// The names `@command/run` and `@base/id` as paths from the file at `path`.
const placed = (path, text) => text.replace(/^import .* from "tsonic\/core";\n/m, "").replace(/ from "@([a-z0-9/-]+)";$/gm, (whole, name) => {
    const target = posix.relative(posix.dirname(path), name.startsWith("command/") ? name : "frontend/" + name);
    return ` from "${target.startsWith(".") ? target : "./" + target}";`;
});

// The sources by their path: { text, rules, native }. `rules` is null for a module without functions without a body, and
// `native` is the file with their code.
async function commandSources() {
    const frontend = await portable(), sources = new Map();
    const named = new Map(frontend.spec.modules.map(row => [row.source, row.rules]));
    const add = (path, bytes, rules = null, native = platform) => sources.set(path, { text: placed(path, bytes.toString()), rules, native });
    for (const { path, bytes } of frontend.files) add("frontend/" + path, bytes, named.get(path));
    await targetSources((path, bytes, external) => add("backend/" + path, bytes, external?.rules), () => {});
    for (const path of (await readdir(shared, { recursive: true })).map(slashed)) {
        if (path.endsWith(".ts")) add("command/" + path, await readFile(join(shared, path)));
    }
    for (const folder of ["command", "libraries"]) for (const name of (await readdir(join(root, folder))).filter(name => name.endsWith(".ts"))) {
        const file = join(root, folder, name), rules = file.replace(/ts$/, "rules.json");
        add(`backend/${folder}/${name}`, await readFile(file), existsSync(rules) ? JSON.parse(await readFile(rules, "utf8")) : null, file.replace(/ts$/, "mjs"));
    }
    return sources;
}

export async function commandPackage(output) {
    const write = async (path, content) => {
        await mkdir(dirname(join(output, path)), { recursive: true });
        await writeFile(join(output, path), content, { flag: "wx" });
    };
    for (const [path, { text, rules, native }] of await commandSources()) {
        await write("src/" + path, text);
        if (rules === null) continue;
        const names = [...new Set(Object.keys(rules).map(name => name.split(".")[0]))], from = slashed(relative(dirname(join(output, "src", path)), native));
        await write("src/" + path.replace(/ts$/, "rules.json"), JSON.stringify(rules, null, 4) + "\n");
        await write("src/" + path.replace(/ts$/, "mjs"), `export { ${names.join(", ")} } from "${from}";\n`);
    }
    await write("package.json", JSON.stringify({ name: "tsonic-mojo", private: true, type: "module", dependencies: { "@tsonic/node-js": "0.1.0" } }, null, 4) + "\n");
    await write("tsonic.json", '{ "main": "src/backend/command/main.ts", "targets": ["js"] }\n');
    await symlink(join(root, "node_modules"), join(output, "node_modules"));
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
    if (process.argv.length !== 3) throw new Error("Usage: node scripts/command-package.mjs NEW_DIRECTORY");
    await commandPackage(resolve(process.argv[2]));
}
