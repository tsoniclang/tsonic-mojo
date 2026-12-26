// The command and the readers as one package that `tsonic-js` builds, once for each test file, and packages that it builds.
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { commandPackage } from "../../scripts/command-package.mjs";
import { limited, limitedAsync, scratch } from "./build.mjs";
import { environment } from "./environment.mjs";

const compiler = fileURLToPath(new URL("dist/start.mjs", new URL("..", import.meta.resolve("@tsonic/javascript"))));
export const folder = scratch("command");
export async function buildCommand(name, entry) {
    const own = join(folder, name);
    await commandPackage("js", own);
    if (entry) cpSync(entry, join(own, "src/backend/command/main.ts"));
    const made = await limitedAsync(process.execPath, [compiler, "build"], own);
    if (made.code !== 0) throw new Error(made.errors.slice(0, 4000));
    return join(own, "out/js/start.mjs");
}

const start = process.env.TSONIC_MOJO_COMMAND ?? await buildCommand("package");
if (!isAbsolute(start)) throw new Error("TSONIC_MOJO_COMMAND must name an absolute path");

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

// The printed invocation in the environment of the client.
export function buildLine(at, out, options = []) {
    const words = out.split("\n").find(text => text.startsWith("mojo build "));
    if (!words) throw new Error("No Mojo build line in " + out);
    const root = join(at, ".pixi/envs/default");
    return [join(root, "bin/mojo"), ["build", "-I", join(root, "lib/mojo"), ...(options.flags ?? options), ...words.split(" ").slice(2)]];
}

// Builds the package and then its program with the line that the command prints. `options` are more options of `mojo build`.
export function builtBy(at, options = []) {
    const { code, out, errors } = run(at, "build");
    if (code !== 0) throw new Error(errors);
    return runBuilt(at, out, options);
}

export function runBuilt(at, out, options = []) {
    const built = limited(...buildLine(at, out, options), { cwd: at });
    if (built.code !== 0) throw new Error(built.errors);
    return limited(join(at, "app"), [], {}, options);
}
