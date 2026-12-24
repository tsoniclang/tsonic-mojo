import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)), environment = ".pixi/envs/default";

export function input(content) { return content; }
export function program() { return "tsonic-mojo " + JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version; }
export function runtime() { return join(root, "dist/mojo"); }

function mojo(folder, words) {
    const own = join(folder, environment, "bin/mojo");
    return spawnSync(existsSync(own) ? own : "mojo", words, { cwd: folder, encoding: "utf8", maxBuffer: 2 ** 28 });
}

export function version(folder) {
    const { error, stdout } = mojo(folder, ["--version"]);
    return error === undefined ? stdout.match(/\d+\.\d+\.\d+/)?.[0] ?? "" : "";
}

export function searched(folder) { return [join(folder, environment, "lib/mojo")].filter(path => existsSync(path)); }

export function documentation(folder, path, beside) {
    const { error, status, stdout, stderr } = mojo(folder, ["doc", ...beside === "" ? [] : ["-I", beside], path]);
    if (error !== undefined || status !== 0) throw new Error(error?.message ?? stderr.trim());
    return stdout;
}

export function contentOf(path) {
    const hash = createHash("sha256");
    const add = (at, name) => {
        if (statSync(at).isDirectory()) for (const next of readdirSync(at).sort()) add(join(at, next), `${name}/${next}`);
        else hash.update(`${name}\0`).update(readFileSync(at)).update("\0");
    };
    add(path, "");
    return hash.digest("hex");
}
