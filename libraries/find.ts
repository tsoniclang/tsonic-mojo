// The packages of an environment of pixi: from a name such as `acme.text` to a package on the disk, versions, and dependencies.
// Not here: what a package contains (`document`).
// Design: LLD 06 section 2.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ObjectValue, TextValue, jsonOf } from "./json";

const own = ".pixi/envs/default";
// Where a package of pixi has its sources in Tsonic, below the folder of the environment.
const sources = "share/tsonic";

export class MojoPackage {
    readonly name: string;
    // The folder with `__init__.mojo`, or the file `name.mojoc`.
    readonly path: string;

    constructor(name: string, path: string) {
        this.name = name;
        this.path = path;
    }
}

// `acme` for `acme.text`.
export function packageName(specifier: string): string { return specifier.split(".")[0]; }

// The first folder that has the package wins, as for `mojo build`.
export function find(specifier: string, folders: string[]): MojoPackage | null {
    const name = packageName(specifier);
    for (const folder of folders) {
        const path = join(folder, name);
        if (existsSync(join(path, "__init__.mojo"))) return new MojoPackage(name, path);
        if (existsSync(`${path}.mojoc`)) return new MojoPackage(name, `${path}.mojoc`);
    }
    return null;
}

// What pixi installed: one file for each package, with its name, its version and what it depends on.
class Installation {
    private readonly folder: string;
    private readonly rows: Map<string, ObjectValue>;

    constructor(folder: string) {
        this.folder = folder;
        let rows = new Map<string, ObjectValue>();
        const records = join(folder, "conda-meta");
        if (existsSync(records)) {
            for (const file of readdirSync(records)) {
                if (!file.endsWith(".json")) continue;
                const row = jsonOf(readFileSync(join(records, file), "utf8"));
                const name = row.text("name");
                rows.set(name, move(row));
            }
        }
        this.rows = move(rows);
    }

    version(name: string): string { return this.rows.has(name) ? this.rows[name].text("version") : ""; }

    // The names without the conditions on the versions.
    depends(name: string): string[] {
        let result: string[] = [];
        if (!this.rows.has(name)) return move(result);
        const row: borrow<ObjectValue> = this.rows[name];
        for (const value of row.list("depends")) if (is<TextValue>(value)) result.add(value.text.split(" ")[0]);
        return move(result);
    }

    // Each package that has sources in Tsonic, with its version, then their folder.
    places(names: string[]): string[] {
        let result: string[] = [];
        for (const name of names) {
            const place = join(this.folder, sources, name);
            if (!this.rows.has(name) || !existsSync(place)) continue;
            result.add(`${name}@${this.version(name)}`);
            result.add(place);
        }
        return move(result);
    }
}

// The version of a package that the application in `folder` uses. Empty if pixi did not install it.
export function versionOf(folder: string, name: string): string { return new Installation(join(folder, own)).version(name); }

// The names below `[dependencies]` in `pixi.toml`.
function wanted(text: string): string[] {
    let names: string[] = [];
    let open = false;
    for (const line of text.split("\n")) {
        const row = line.trim();
        if (row.startsWith("[")) open = row === "[dependencies]";
        else if (open && row.contains("=") && !row.startsWith("#")) names.add(row.split("=")[0].trim().split("\"").join(""));
    }
    return move(names);
}

// The direct dependencies of the package in `folder`: for each one its name with its version, and its folder.
export function dependencies(folder: string, application: boolean): string[] {
    if (!application) {
        const installed = new Installation(join(folder, "../../.."));
        return installed.places(installed.depends(basename(folder)));
    }
    const path = join(folder, "pixi.toml");
    if (!existsSync(path)) return [];
    return new Installation(join(folder, own)).places(wanted(readFileSync(path, "utf8")));
}
