// Release trial on Linux x64, separate from npm test.
// node scripts/pixi.mjs INSTALL GLOBALS_MOJO NODE_MOJO JSON
// INSTALL is a staged bin, share and lib tree with notices. The other inputs are library checkouts.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const launcher = new URL("../launcher/", import.meta.resolve("@tsonic/host/build"));
const { pack, stageBackend, stageBinary } = await import(new URL("release.mjs", launcher));
const { machine, suffix } = await import(new URL("program.mjs", launcher));
const inputs = process.argv.slice(2).map(path => resolve(path));
assert.equal(inputs.length, 4, "Expected command installation, globals-mojo, node-mojo and JSON directories");
const [installation, globals, node, json] = inputs;
mkdirSync(join(root, ".temp"), { recursive: true });
const trial = mkdtempSync(join(root, ".temp/pixi-"));
const output = join(trial, "channel");
const channel = pathToFileURL(output).href;
const executable = "tsonic-mojo";
const read = file => readFileSync(file, "utf8");
const metadata = folder => JSON.parse(read(join(folder, "package.json")));
const name = library => metadata(library).name.split("/").at(-1);
const environment = folder => join(folder, ".pixi/envs/default");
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

function workspace(label, text) {
    const folder = join(trial, label);
    mkdirSync(folder);
    writeFileSync(join(folder, "pixi.toml"), text);
    run(folder, "pixi", ["install"]);
    return folder;
}

function buildPackages() {
    const builder = workspace("builder", `[workspace]
name = "builder"
channels = ["conda-forge"]
platforms = ["linux-64"]

[dependencies]
rattler-build = "*"
`);
    console.log(run(builder, "pixi", ["run", "rattler-build", "--version"]).trim());
    for (const folder of [globals, node, json]) {
        run(builder, "pixi", [
            "run", "rattler-build", "build", "--experimental", "--no-include-recipe",
            "--recipe", join(folder, "recipe.yaml"), "--output-dir", output,
            "-c", "https://conda.modular.com/max", "-c", "conda-forge",
        ]);
        console.log("Packaged", folder);
    }
}

function addChannel(text) {
    const change = text.replace("channels = [", `channels = ["${channel}", `);
    assert.notEqual(change, text);
    return change;
}

// Read the actual installed record, including its source channel and compiler pin.
function record(prefix, id, manifest) {
    const records = join(prefix, "conda-meta");
    const installed = readdirSync(records).filter(file => file.endsWith(".json"))
        .map(file => JSON.parse(read(join(records, file)))).filter(row => row.name === id);
    assert.equal(installed.length, 1, id);
    const [row] = installed;
    assert.ok(row.url.startsWith(channel + "/linux-64/"), row.url);
    const compiler = manifest.match(/^mojo = "==([0-9.]+)"$/m)[1];
    const glibc = manifest.match(/glibc = "([0-9.]+)"/)[1];
    assert.ok(row.depends.includes("mojo-compiler ==" + compiler), id);
    if (id !== name(json)) assert.ok(row.depends.includes("__glibc >=" + glibc), id);
    return row;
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
    run(trial, "npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", ...packages]);
    const modules = join(trial, "node_modules");
    const prefix = join(modules, name + "-" + suffix(host));
    const command = join(prefix, "bin", executable);
    assert.equal(metadata(prefix).version, version);
    assert.equal(run(trial, command, ["--version"]).trim(), executable + " " + version);
    verifyRuntime(prefix, command);
    const bin = join(modules, ".bin");
    env.PATH = bin + ":" + env.PATH;
    return join(bin, "tsonic");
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

function verifyLibrary(prefix, library, manifest) {
    const id = name(library);
    const row = record(prefix, id, manifest);
    const project = metadata(library);
    assert.equal(row.version, project.version);
    const relative = join("share", "tsonic", id);
    const installed = join(prefix, relative);
    const files = project.files.flatMap(entry => tree(library, entry)).sort();
    assert.deepEqual(tree(installed, "").sort(), files);
    assert.deepEqual(row.files.sort(), files.map(file => join(relative, file)));
    for (const file of files) {
        assert.deepEqual(readFileSync(join(library, file)), readFileSync(join(installed, file)), file);
    }
    console.log(id, row.version, files.length, "files verified");
}

function client(command, label, libraries, source, wanted) {
    const folder = join(trial, label);
    mkdirSync(folder);
    run(folder, command, ["new", "mojo"]);
    const path = join(folder, "pixi.toml");
    const packages = libraries.map(name).map(id => `${id} = "*"`).join("\n");
    const manifest = addChannel(read(path)).replace("[dependencies]", "[dependencies]\n" + packages);
    writeFileSync(path, manifest);
    writeFileSync(join(folder, "src/main.ts"), source);
    run(folder, "pixi", ["install"]);
    for (const library of libraries) verifyLibrary(environment(folder), library, manifest);
    run(folder, "pixi", ["run", "build"]);
    assert.equal(run(folder, join(folder, "app"), []), wanted);
    console.log(label, "passed");
}

buildPackages();
const command = installCommand();
const example = read(join(json, "README.md")).match(/^```ts\n([\s\S]+?)^```$/m)[1];
client(command, "json", [json], example, "");
client(command, "combined", [globals, node], `import { Math, console } from "js:globals";
import { basename } from "node:path";

export function main(): void {
    console.log(basename("box/distance") + " = " + \`\${Math.hypot(3.0, 4.0)}\`);
}
`, "distance = 5\n");
