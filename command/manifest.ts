// The text of `manifest.json`, field by field. It tells a caller what the output has and how it is built.
import { List, rowAt, rowCount } from "@platform/list";
import { MojoExport, MojoManifest } from "../src/project/manifest";

function digit(value: uint32): string { return "0123456789abcdef".split("")[value]; }

// A text of JSON.
export function quoted(text: string): string {
    let parts: string[] = [];
    for (const code of text) {
        if (code === "\"".code) parts.add("\\\"");
        else if (code === "\\".code) parts.add("\\\\");
        else if (code >= 32) parts.add(string.fromCode(code) ?? "");
        else parts.add(`\\u00${code >= 16 ? "1" : "0"}${digit(code % 16)}`);
    }
    return `"${parts.join("")}"`;
}

function texts(rows: List<string>): string {
    let parts: string[] = [];
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) parts.add(quoted(rowAt(rows, position)));
    return `[${parts.join(", ")}]`;
}

function listed(rows: Slice<string>): string { return rows.count === 0 ? "[]" : `[\n    ${rows.join(",\n    ")}\n  ]`; }

// `program` is the program with its version, and `mojo` the version that it is made for.
export function manifestText(manifest: MojoManifest, program: string, mojo: string): string {
    let entries: string[] = [];
    for (let position: uint32 = 0; position < rowCount(manifest.exports); position += 1) {
        const row: borrow<MojoExport> = rowAt(manifest.exports, position);
        entries.add(`{ "module": ${quoted(row.module)}, "name": ${quoted(row.name)}, "symbol": ${quoted(row.symbol)}, "fails": ${row.fails ? "true" : "false"} }`);
    }
    const start = manifest.start ? quoted("start.mojo") : "null";
    return `{
  "target": "mojo",
  "program": ${quoted(program)},
  "mojo": ${quoted(mojo)},
  "options": ${texts(manifest.options)},
  "start": ${start},
  "files": ${texts(manifest.files)},
  "exports": ${listed(entries)},
  "packages": []
}
`;
}
