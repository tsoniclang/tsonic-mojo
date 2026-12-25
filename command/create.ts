// The files of a new package for Mojo.
import { List, rowAt, rowCount } from "@platform/list";
import { plainName } from "@command/output/create";
import { NewFile } from "@command/target";
import { buildOptions } from "../src/project/options";
import { pinned } from "../libraries/standard";
import { quoted } from "./manifest";

const packageText = `[workspace]
name = "app"
channels = ["https://conda.modular.com/max", "conda-forge"]
platforms = [{ subdir = "linux-64", glibc = "2.38" }]

[dependencies]
mojo = "==${pinned}"
`;

// The editor opens the file for this target if there is one.
const editorText = `{
    "compilerOptions": {
        "module": "nodenext",
        "moduleSuffixes": [".mojo", ""],
        "allowImportingTsExtensions": true,
        "noEmit": true
    },
    "include": ["src"]
}
`;

// The line printed after a build and used in a new application.
export function buildLine(output: string, options: List<string>): string {
    const place = plainName(output) ? output : "'" + output.split("'").join("'\\''") + "'";
    let words: string[] = [];
    for (let position: uint32 = 0; position < rowCount(options); position += 1) words.add(rowAt(options, position));
    return `mojo build -I ${place} ${words.join(" ")} ${place}/start.mojo -o app`;
}

export function created(library: boolean, output: string): NewFile[] {
    let files: NewFile[] = [];
    let task = "";
    if (!library) {
        const line = buildLine(output, buildOptions());
        task = `\n[tasks]\nbuild = ${quoted("tsonic-mojo build && " + line)}\n`;
    }
    files.add(new NewFile("pixi.toml", packageText + task));
    files.add(new NewFile("tsconfig.json", editorText));
    return move(files);
}
