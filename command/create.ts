// The files of a new package for Mojo.
import { NewFile } from "@command/target";
import { pinned } from "../libraries/standard";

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

export function created(): NewFile[] {
    let files: NewFile[] = [];
    files.add(new NewFile("pixi.toml", packageText));
    files.add(new NewFile("tsconfig.json", editorText));
    return move(files);
}
