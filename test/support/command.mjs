// The command and the readers as one package that `tsonic-js` builds, once for each test file, and packages that it builds.
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { commandPackage } from "../../scripts/command-package.mjs";
import { limited, scratch } from "./build.mjs";
import { environment } from "./environment.mjs";

const compiler = fileURLToPath(new URL("dist/start.mjs", new URL("..", import.meta.resolve("@tsonic/javascript"))));
export const folder = scratch("command");
const own = join(folder, "package"), start = join(own, "out/js/start.mjs");
await commandPackage("js", own);
const made = limited(process.execPath, [compiler, "build"], { cwd: own });
if (made.code !== 0) throw new Error(made.errors.slice(0, 4000));

// The words that start the command.
export const command = [process.execPath, "--max-old-space-size=8000", start];
export const run = (at, ...words) => limited(process.execPath, [start, ...words], { cwd: at });

// A copy of a package in a new folder with an environment, after a change of one of its files.
export function placed(name, source, packages, path = null, change = text => text) {
    const at = join(folder, name);
    cpSync(source, at, { recursive: true });
    environment(at, packages);
    if (path !== null) writeChanged(join(at, path), change);
    return at;
}

function writeChanged(path, change) {
    const old = readFileSync(path, "utf8"), text = change(old);
    if (text === old) throw new Error("Nothing changed in " + path);
    writeFileSync(path, text);
}

// Builds the package and then its program with the line that the command prints. `options` are more options of `mojo build`.
export function builtBy(at, options = []) {
    const { code, out, errors } = run(at, "build");
    if (code !== 0) throw new Error(errors);
    const words = out.split("\n").find(text => text.startsWith("mojo build ")).split(" ").slice(1);
    const built = limited(join(at, ".pixi/envs/default/bin/mojo"), [words[0], "-I", join(at, ".pixi/envs/default/lib/mojo"), ...options, ...words.slice(1)], { cwd: at });
    if (built.code !== 0) throw new Error(built.errors);
    return limited(join(at, "app"), []);
}
