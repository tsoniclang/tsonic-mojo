// The finished command `tsonic-mojo`, which needs no Node:
//   node scripts/native-command.mjs PACKAGE NEW_DIRECTORY COMMAND…
// PACKAGE is what `command-package.mjs mojo` has written, with its environment from pixi. COMMAND is a `tsonic-mojo` that compiles it.
import { spawnSync } from "node:child_process";
import { chmod, copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

function ran(folder, command, words) {
    const { status, stdout, stderr, error } = spawnSync(command, words, { cwd: folder, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (status !== 0) throw new Error(`${command} ends with ${status ?? error}\n${stderr.slice(-8000)}`);
    return stdout;
}

// Threads of Mojo at the same time. Each of them needs memory.
const threads = "8";

export async function nativeCommand(folder, output, [command, ...words]) {
    const line = ran(folder, command, [...words, "build"]).split("\n").find(text => text.startsWith("mojo build "));
    ran(folder, join(folder, ".pixi/envs/default/bin/mojo"), ["build", "-O3", "--num-threads", threads, ...line.split(" ").slice(2)]);
    const share = join(output, "share/tsonic-mojo"), program = join(output, "bin/tsonic-mojo");
    await mkdir(output);
    for (const path of [join(output, "bin"), join(share, "mojo")]) await mkdir(path, { recursive: true });
    await copyFile(join(folder, "app"), program);
    await chmod(program, 0o755);
    await writeFile(join(share, "version"), JSON.parse(await readFile(join(root, "package.json"), "utf8")).version + "\n");
    await cp(join(root, "dist/mojo/tsonic_runtime"), join(share, "mojo/tsonic_runtime"), { recursive: true });
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [, , folder, output, ...command] = process.argv;
    if (command.length === 0) throw new Error("Usage: node scripts/native-command.mjs PACKAGE NEW_DIRECTORY COMMAND…");
    await nativeCommand(resolve(folder), resolve(output), command);
}
