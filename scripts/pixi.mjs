// Release trial on Linux x64, separate from npm test.
// node scripts/pixi.mjs INSTALL GLOBALS_MOJO NODE_MOJO JSON
// INSTALL is a staged bin, share and lib tree with notices. The other inputs are library checkouts.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(import.meta.dirname, "..");
const launcher = new URL("../launcher/", import.meta.resolve("@tsonic/host/build"));
const { pack, stageBackend, stageBinary } = await import(new URL("release.mjs", launcher));
const { machine, suffix } = await import(new URL("program.mjs", launcher));
const inputs = process.argv.slice(2).map(path => resolve(path));
assert.equal(inputs.length, 4, "Expected command installation, globals-mojo, node-mojo and JSON directories");
const [installation, globals, node, json] = inputs;
mkdirSync(join(root, ".temp"), { recursive: true });
const trial = mkdtempSync(join(root, ".temp/pixi-"));
const executable = "tsonic-mojo";
const read = file => readFileSync(file, "utf8");
const metadata = folder => JSON.parse(read(join(folder, "package.json")));
const env = { ...process.env, LC_ALL: "C" };
delete env.TSONIC_MOJO;
delete env.LD_LIBRARY_PATH;
delete env.LD_PRELOAD;
console.log("Working in", trial);

function run(cwd, program, args) {
    return execFileSync(program, args, {
        cwd, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
    });
}

function installArchives(folder, packages) {
    run(folder, "npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", ...packages]);
}

function installCommand() {
    const host = machine();
    assert.equal(suffix(host), "linux-x64");
    const { name, version } = metadata(root);
    const backend = join(trial, "backend"), binary = join(trial, "binary");
    assert.equal(read(join(installation, "share", executable, "version")).trim(), version);
    cpSync(installation, binary, { recursive: true, verbatimSymlinks: true });
    cpSync(join(root, "LICENSE"), join(binary, "LICENSE"));
    stageBackend(backend, "mojo", version);
    stageBinary(binary, "mojo", version, host);
    const packages = [fileURLToPath(launcher), backend, binary].map(path => pack(path, trial));
    writeFileSync(join(trial, "package.json"), '{"private":true}');
    installArchives(trial, packages);
    const modules = join(trial, "node_modules");
    const prefix = join(modules, name + "-" + suffix(host));
    const command = join(prefix, "bin", executable);
    assert.equal(metadata(prefix).version, version);
    assert.equal(run(trial, command, ["--version"]).trim(), executable + " " + version);
    verifyRuntime(prefix, command);
    return packages;
}

function verifyRuntime(prefix, command) {
    const dynamic = run(trial, "readelf", ["-d", command]);
    const paths = dynamic.split("\n").filter(line => /\((?:RPATH|RUNPATH)\)/.test(line));
    assert.equal(paths.length, 1);
    assert.ok(paths[0].endsWith("[$ORIGIN/../lib]"), paths[0]);
    const linked = run(trial, "ldd", [command]);
    assert.ok(!linked.includes("not found"), linked);
    for (const lib of ["KGENCompilerRTShared", "AsyncRTRuntimeGlobals", "MSupportGlobals", "LLVMSupport"]) {
        const runtime = "lib" + lib + ".so";
        const rowText = linked.split("\n").find(line => line.trimStart().startsWith(runtime + " => "));
        assert.ok(rowText, runtime);
        const path = rowText.split(" => ")[1].split(" (")[0];
        assert.equal(realpathSync(path), realpathSync(join(prefix, "lib", runtime)));
        console.log("Loaded", path);
    }
}

function tree(folder, file) {
    const path = join(folder, file);
    return statSync(path).isDirectory()
        ? readdirSync(path).flatMap(child => tree(folder, join(file, child)))
        : [file];
}

function verifyLibrary(folder, library) {
    const { name, version, files } = metadata(library);
    const path = join(folder, "node_modules", name);
    const installed = metadata(path);
    assert.equal(installed.name, name);
    assert.equal(installed.version, version);
    assert.ok(Object.hasOwn(metadata(folder).dependencies, name));
    const listed = files.flatMap(entry => tree(library, entry)).sort();
    const ordinary = file => !/^(?:README|LICEN[CS]E)(?:\..*)?$|^package\.json$/i.test(file);
    assert.deepEqual(tree(path, "").filter(ordinary).sort(), listed.filter(ordinary));
    for (const file of listed) {
        assert.deepEqual(readFileSync(join(library, file)), readFileSync(join(path, file)), file);
    }
    console.log(name, version, listed.length, "files verified");
}

function tsonic(folder, ...words) {
    return run(folder, "pixi", ["run", "npx", "--offline", "tsonic", ...words]);
}

function checkNative(folder) {
    try {
        tsonic(folder, "check");
    } catch (error) {
        const text = error.stderr ?? "";
        if (error.status !== 1 || !text.includes("MOJO_DEPENDENCY")) throw error;
        const lines = [...text.matchAll(/Run pixi add ((?:"[^"\r\n]+" *)+)$/gm)];
        assert.equal(lines.length, 1, text);
        const args = [...lines[0][1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
        console.log(lines[0][0]);
        run(folder, "pixi", ["add", ...args]);
        tsonic(folder, "check");
    }
}

function client(packages, label, libraries, source, wanted) {
    const folder = join(trial, label);
    mkdirSync(folder);
    run(folder, "pixi", ["init", "-c", "https://conda.modular.com/max/", "-c", "conda-forge"]);
    run(folder, "pixi", ["add", "mojo"]);
    console.log(run(folder, "pixi", ["run", "mojo", "--version"]).trim());
    run(folder, "npm", ["init", "-y"]);
    installArchives(folder, [...packages, ...libraries.map(library => pack(library, trial))]);
    run(folder, "npx", ["--offline", "tsonic", "new", "mojo"]);
    for (const library of libraries) verifyLibrary(folder, library);
    writeFileSync(join(folder, "src/main.ts"), source);
    checkNative(folder);
    const printed = tsonic(folder, "build").trim().split("\n").at(-1);
    assert.equal(printed, "mojo build -I out/mojo out/mojo/start.mojo -o app");
    run(folder, "pixi", ["run", ...printed.split(" ")]);
    assert.equal(run(folder, join(folder, "app"), []), wanted);
    console.log(label, "passed");
}

const packages = installCommand();
const example = read(join(json, "README.md")).match(/^```ts\n([\s\S]+?)^```$/m)[1];
client(packages, "json", [json], example, "");
client(packages, "combined", [globals, node], `import { Math, console } from "js:globals";
import { basename } from "node:path";

export function main(): void {
    console.log(basename("box/distance") + " = " + \`\${Math.hypot(3.0, 4.0)}\`);
}
`, "distance = 5\n");
