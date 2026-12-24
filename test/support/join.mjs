// Runs the calls of many cases in one program of Mojo. Every output has its own folder in it.
import { cpSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMojo, limited, scratch } from "./build.mjs";
import { write } from "./program.mjs";

const { called } = await import(new URL("../test/cases/values.mjs", import.meta.resolve("@tsonic/host/build")));

const runtime = fileURLToPath(new URL("../../src/runtime/", import.meta.url));
// Texts of bits, because these values have no literal.
const floats = {
    NaN: ["0x7FC00000", "0x7FF8000000000000"], Infinity: ["0x7F800000", "0x7FF0000000000000"],
    "-Infinity": ["0xFF800000", "0xFFF0000000000000"], "-0": ["0x80000000", "0x8000000000000000"],
};

const support = `
from std.memory import bitcast
from tsonic_runtime.fault import Failure


def begin(position: Int):
    print("call", position, flush=True)


def show(value: Bool):
    print("truth", 1 if value else 0, flush=True)


def show(value: Optional[Bool]):
    if value:
        show(value.value())
    else:
        print("none", flush=True)


def show(value: Optional[String]):
    if value:
        show(value.value())
    else:
        print("none", flush=True)


def show[D: DType](value: Optional[Scalar[D]]):
    if value:
        show(value.value())
    else:
        print("none", flush=True)


def show(value: String):
    var line = String("text ")
    for byte in value.as_bytes():
        line += String(Int(byte)) + ","
    print(line, flush=True)


def show[D: DType](value: Scalar[D]):
    comptime if D == DType.float64:
        print("float64", bitcast[DType.uint64](value), flush=True)
    elif D == DType.float32:
        print("float32", bitcast[DType.uint32](value), flush=True)
    else:
        print(D, value, flush=True)


def thrown(failure: Failure):
    show(failure.text)
    print("thrown", flush=True)
`;

function text(value) {
    return JSON.stringify(value).replace(/\\u00([0-9a-f]{2})/g, "\\x$1").replace(/\\[bf]/g, found => found === "\\b" ? "\\x08" : "\\x0c");
}

// A literal of the type that the function wants.
function literal(value, type) {
    if (value === null) return "None";
    if (typeof value === "string") return text(value);
    if (typeof value === "boolean") return value ? "True" : "False";
    if (typeof value === "number") return type + "(" + value + ")";
    if (value?.integer !== undefined) return type + "(" + value.integer + ")";
    if (value?.float in floats) {
        const single = type === "Float32", bits = floats[value.float][single ? 0 : 1];
        return "bitcast[DType.float" + (single ? "32](UInt32(" : "64](UInt64(") + bits + "))";
    }
    if (value?.float !== undefined) return type + "(" + value.float + ")";
    throw new Error("An argument that is not written yet");
}

// The inputs and the result of a function, from the text of the output.
function signature(files, module, symbol) {
    const file = files.find(row => row.path === module.replaceAll(".", "/") + ".mojo");
    const name = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const found = new RegExp("^def " + name + "\\((.*)\\)(?: raises \\w+)?(?: -> (.*))?:$", "m").exec(file.text);
    if (found === null) throw new Error("no function " + symbol + " in " + module);
    const types = found[1] === "" ? [] : found[1].split(", ").map(input => input.slice(input.indexOf(": ") + 2));
    return { types, result: found[2] ?? null };
}

function writeCall({ files, exports }, folder, row, position) {
    const { module, symbol, fails } = exports.find(entry => entry.name === row.call);
    const { types, result } = signature(files, module, symbol);
    const alias = "call_" + position, inputs = (row.with ?? []).map((value, i) => literal(value, types[i])).join(", ");
    const run = result === null ? alias + "(" + inputs + ")" : "show(" + alias + "(" + inputs + "))";
    const body = fails ? "    try:\n        " + run + "\n    except failure:\n        thrown(failure)\n" : "    " + run + "\n";
    return {
        head: "from " + module.replace("tsonic_program", folder) + " import " + symbol + " as " + alias + "\n",
        body: "\n\ndef run_" + position + "():\n    begin(" + position + ")\n" + body, line: "    run_" + position + "()\n",
    };
}

function number(kind, digits) {
    if (/^u?int(?:8|16|32)$/.test(kind)) return Number(digits);
    if (/^u?int64$/.test(kind)) return BigInt(digits);
    const view = new DataView(new ArrayBuffer(8));
    if (kind === "float32") {
        view.setUint32(0, Number(digits));
        return view.getFloat32(0);
    }
    if (kind !== "float64") throw new Error("unexpected line " + kind + " " + digits);
    view.setBigUint64(0, BigInt(digits));
    return view.getFloat64(0);
}

function resultOf(lines) {
    if (lines.length === 0) return called(() => undefined, [], value => value);
    const [kind, rest = ""] = lines[0].split(" ");
    const value = kind === "none" ? null : kind === "text" ? Buffer.from(rest.split(",").filter(Boolean).map(Number)).toString() : kind === "truth" ? rest === "1" : number(kind, rest);
    return lines[1] === "thrown" ? { throws: value } : called(() => value, [], given => given);
}

// `outputs` are { files, exports, calls }. The answer has the results of the calls of each one.
export async function runJoined(outputs) {
    const folder = scratch("cases"), rows = [];
    cpSync(runtime, join(folder, "tsonic_runtime"), { recursive: true, filter: path => !path.endsWith(".ts") });
    outputs.forEach((output, i) => {
        for (const file of output.files) {
            if (file.path.startsWith("tsonic_program/")) write(folder, file.path.replace("tsonic_program", "case_" + i), file.text.replaceAll("tsonic_program.", "case_" + i + "."));
        }
        for (const call of output.calls) rows.push({ i, ...writeCall(output, "case_" + i, call, rows.length) });
    });
    write(folder, "support.mojo", support);
    write(folder, "main.mojo", "from std.memory import bitcast\nfrom support import begin, show, thrown\n" + rows.map(row => row.head).join("") + rows.map(row => row.body).join("") +
        "\n\ndef main():\n" + rows.map(row => row.line).join(""));
    const { code, out, errors } = limited(buildMojo(join(folder, "main.mojo"), ["-I", folder]), []);
    const found = out.split(/^call \d+\n/m).slice(1).map(part => part.split("\n").filter(Boolean));
    if (code !== 0 || found.length !== rows.length) throw new Error("the program ended with " + code + " after " + found.length + " of " + rows.length + " calls\n" + errors.slice(0, 4000));
    const results = await Promise.all(found.map(lines => resultOf(lines)));
    return outputs.map((_, i) => rows.flatMap((row, position) => row.i === i ? [results[position]] : []));
}
