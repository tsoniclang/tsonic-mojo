// The files of a new package for Mojo.
import { NewFile } from "@command/target";
import { buildLine } from "./build";
import { pinned } from "../libraries/standard";
import { quoted } from "@command/output/json";

const packageText = `[workspace]
name = "app"
channels = ["https://conda.modular.com/max", "conda-forge"]
platforms = [{ subdir = "linux-64", glibc = "2.38" }, "osx-arm64"]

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

export function created(library: boolean, output: string): NewFile[] {
    let files: NewFile[] = [];
    let task = "";
    if (!library) {
        const line = buildLine(output);
        task = `\n[tasks]\nbuild = ${quoted("tsonic build && " + line)}\n`;
    }
    files.add(new NewFile("pixi.toml", packageText + task));
    files.add(new NewFile("tsconfig.json", editorText));
    return move(files);
}
