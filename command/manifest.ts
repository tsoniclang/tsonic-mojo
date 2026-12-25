// The text of `manifest.json`, field by field. It tells a caller what the output has and how it is built.
import { List, rowAt, rowCount } from "@platform/list";
import { MojoExport, MojoManifest } from "../src/project/manifest";
import { PackageIdentity } from "../libraries/describe";

const digits: string[16] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "a", "b", "c", "d", "e", "f"];

// A text of JSON.
export function quoted(text: string): string {
    let parts: string[] = [];
    for (const code of text) {
        if (code === "\"".code) parts.add("\\\"");
        else if (code === "\\".code) parts.add("\\\\");
        else if (code >= 32) parts.add(string.fromCode(code) ?? "");
        else parts.add(`\\u00${code >= 16 ? "1" : "0"}${digits[code % 16]}`);
    }
    return `"${parts.join("")}"`;
}

function texts(rows: List<string>): string {
    let parts: string[] = [];
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) parts.add(quoted(rowAt(rows, position)));
    return `[${parts.join(", ")}]`;
}

function listed(rows: Slice<string>): string { return rows.count === 0 ? "[]" : `[\n    ${rows.join(",\n    ")}\n  ]`; }

// The reader gives the packages and the command supplies both versions.
export function manifestText(manifest: MojoManifest, program: string, mojo: string, packages: Slice<PackageIdentity>): string {
    let entries: string[] = [];
    for (let position: uint32 = 0; position < rowCount(manifest.exports); position += 1) {
        const row: borrow<MojoExport> = rowAt(manifest.exports, position);
        const flags = `"fails": ${row.fails ? "true" : "false"}, "waits": ${row.waits ? "true" : "false"}`;
        entries.add(`{ "module": ${quoted(row.module)}, "name": ${quoted(row.name)}, "symbol": ${quoted(row.symbol)}, ${flags} }`);
    }
    let sources: string[] = [];
    for (const row of packages) {
        sources.add(`{ "name": ${quoted(row.name)}, "version": ${quoted(row.version)}, "content": ${quoted(row.content)} }`);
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
  "packages": ${listed(sources)}
}
`;
}
