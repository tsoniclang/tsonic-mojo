// Target-specific operations for the shared handbook runner.
import { appendFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { limitedAsync } from "./build.mjs";
import { buildLine, command } from "./command.mjs";
import { environment } from "./environment.mjs";

function literal(value) {
    if (typeof value === "bigint") return String(value);
    if (Object.is(value, -0)) return "-0.0";
    if (value === Infinity) return "(1.0 / 0.0)";
    if (value === -Infinity) return "(-1.0 / 0.0)";
    if (Number.isNaN(value)) return "(0.0 / 0.0)";
    if (value === null || ["boolean", "string", "number"].includes(typeof value)) return JSON.stringify(value);
    throw new Error("Expected a literal input or result");
}

function different(value, wanted) {
    if (wanted === null) return value + " !== null";
    const absent = value + " === null || ";
    if (Number.isNaN(wanted)) return absent + value + " === " + value;
    const test = absent + value + " !== " + literal(wanted);
    if (wanted !== 0) return test;
    // Equality alone cannot distinguish the two floating zeros.
    const zero = Object.is(wanted, -0) ? "-0" : "0";
    return test + " || `${" + value + "}` !== " + JSON.stringify(zero);
}

function check(call, i) {
    const invoke = (call.wait ? "await " : "") + "given" + i + "(" + call.inputs.map(literal).join(", ") + ")";
    const wrong = 'throw new Error("Unexpected result of ' + call.name + '");';
    if (call.throws !== undefined) return [
        "try { " + invoke + "; } catch (error) {",
        "    if (error.message === " + literal(call.throws) + ") return;",
        "    throw move(error);",
        "}", wrong,
    ];
    if (call.spread) return [
        "let index: uint32 = 0;",
        "for (const item of " + invoke + ") {",
        ...call.gives.map((v, n) => "    if (index === " + n + " && (" + different("item", v) + ")) " + wrong),
        "    index += 1;",
        "}",
        "if (index !== " + call.gives.length + ") " + wrong,
    ];
    const result = "value" + i;
    return ["const " + result + " = " + invoke + ";", "if (" + different(result, call.gives) + ") " + wrong];
}

function body(name, waits, lines) {
    return "export " + (waits ? "async " : "") + "function " + name + "(): " + (waits ? "Task<void>" : "void")
        + " {\n" + lines.map(line => "    " + line + "\n").join("") + "}\n";
}

// A helper outside each project can see only its exported functions.
export function application(projects) {
    const files = new Map(), imports = [], statements = [];
    let async = false;
    projects.forEach(({ sources, outcome, calls }, index) => {
        const folder = "example" + index;
        for (const [path, code] of sources) {
            if (!path.startsWith("src/")) throw new Error("Expected a source file in src");
            if (path.endsWith(".mojo")) files.set("src/__init__.mojo", "");
            files.set("src/" + folder + "/" + path.slice(4), code);
        }
        const waits = calls.some(call => call.wait);
        const names = calls.map((call, i) => call.name + " as given" + i);
        const from = 'import { ' + names.join(", ") + ' } from "./' + folder + '/' + outcome.file.slice(4) + '";\n';
        files.set("src/verify" + index + ".ts", from + body("verify", waits, calls.flatMap(check)));
        imports.push('import { verify as run' + index + ' } from "./verify' + index + '.ts";');
        statements.push((waits ? "await " : "") + "run" + index + "();");
        async ||= waits;
    });
    const entry = "src/main.ts";
    files.set(entry, imports.join("\n") + "\n" + body("main", async, statements));
    return { files, entry };
}

async function install(place, packages) {
    const gpu = packages.find(row => row.name === "@tsonic/gpu");
    const others = packages.filter(row => row !== gpu);
    environment(place, others.map(({ name, source, version }) => ({ name: name.split("/").at(-1), version, tsonic: source })));
    if (gpu) {
        const helper = pathToFileURL(join(gpu.source, "test/support/install.mjs"));
        const { install } = await import(helper);
        await install(place, ["mojo"]);
        await appendFile(join(place, "pixi.toml"), 'gpu = "*"\n');
    }
}

async function run(place, [program, ...args]) {
    const { code, out, errors } = await limitedAsync(program, args, place);
    return { status: code, output: out, text: out + errors };
}

export async function compile(place, libraries, build) {
    await install(place, libraries);
    return run(place, [...command, build ? "build" : "check"]);
}

async function checked(place, args) {
    const result = await run(place, args);
    if (result.status !== 0) throw new Error(result.text);
    return result.output;
}

function build(place, output) {
    const [tool, args] = buildLine(place, output, ["-j", "1", "-O1"]);
    return checked(place, [tool, ...args]);
}

export async function execute(place, output) {
    await build(place, output);
    return run(place, [join(place, "app")]);
}

export async function commands(place, lines, libraries) {
    await install(place, libraries);
    let printed;
    for (const line of lines) {
        if (line === "pixi run build") {
            const output = await checked(place, [...command, "build"]);
            await build(place, output);
        } else if (line === "./app") {
            await checked(place, [join(place, "app")]);
        } else if (line.startsWith("pixi run tsonic-mojo ")) {
            printed = await checked(place, [...command, ...line.split(/\s+/).slice(3)]);
        } else if (line.startsWith("pixi run mojo build ") && printed?.split("\n").includes(line.slice(9))) {
            await build(place, printed);
        } else {
            throw new Error("Unexpected command " + line);
        }
    }
}
