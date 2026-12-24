import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";

// Mojo from the environment of pixi or from `TSONIC_MOJO`.
const mojo = process.env.TSONIC_MOJO ?? "mojo";
const cores = 6, seconds = 600;
const limits = ["--user", "--scope", "-q", "-p", "MemoryMax=8G", "-p", "MemorySwapMax=0", "-p", "TasksMax=400",
    "taskset", "-c", "0-" + (cores - 1), "timeout", String(seconds)];

// A new folder for the files of a test.
export function scratch(name) {
    mkdirSync(resolve(".temp"), { recursive: true });
    return mkdtempSync(resolve(".temp", name + "-"));
}

export function limited(command, args, options = {}) {
    const child = spawnSync("systemd-run", [...limits, command, ...args], { encoding: "utf8", maxBuffer: 1 << 28, ...options });
    if (child.error) throw child.error;
    return { code: child.status, out: child.stdout, errors: child.stderr };
}

// What the source itself can say: a value that is stored and never read, a constant condition, and an operand behind one.
const said = /constant value on (left|right) side of|unreachable code after|assignment to '.*' was never used|condition always evaluates to|expression of '.*' is dead/;

// Builds a program and gives its path. Every other warning fails.
export function buildMojo(source, options = []) {
    const program = source.replace(/\.mojo$/, "");
    const { code, errors } = limited(mojo, ["build", "-j", String(cores), ...options, source, "-o", program]);
    const warnings = errors.split("\n").filter(line => line.includes(": warning: ") && !said.test(line));
    if (code !== 0 || warnings.length > 0) throw new Error("mojo build " + source + " (" + code + ")\n" + (code === 0 ? warnings.join("\n") : errors.split(/\n(?=\S*Imported from)/).filter(part => part.includes(": error: ")).join("\n") || errors).slice(0, 12000));
    return program;
}

export function runMojo(source, options = []) { return limited(buildMojo(source, options), []); }

export { join };
