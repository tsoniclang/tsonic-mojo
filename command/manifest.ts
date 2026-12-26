// The text of `manifest.json`, field by field. It tells a caller what the output has and how it is built.
import { listed, quoted, texts } from "@command/output/json";
import { rowAt, rowCount } from "@platform/list";
import { MojoExport, MojoManifest } from "../src/project/manifest";
import { PackageIdentity } from "../libraries/describe";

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
  "start": ${start},
  "files": ${texts(manifest.files)},
  "exports": ${listed(entries)},
  "packages": ${listed(sources)}
}
`;
}
