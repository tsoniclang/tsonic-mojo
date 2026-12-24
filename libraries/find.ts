// Structure only: `versionOf` and `dependencies` are stubs.
// Owns: from a name such as `acme.text` to a package on the disk; the dependencies that pixi installed.
// Not here: what the package contains (`document`).
// Design: LLD 06 section 2, LLD 07 section 4 (`installed`). Follow libraries/find.mjs of tsonic-js. Different in Mojo: there are no nested
// folders of packages; pixi has one environment with one version of each package, and its lock file says who depends on whom.
// Steps: 1. a reader for the rows of `pixi.lock` with `name`, `version` and `depends`, and for `[dependencies]` of `pixi.toml`; 2. `versionOf`;
// 3. `dependencies`, which `Target.installed` gives to the shared command; 4. two packages that need different versions: MOJO_LINK.
// Proved by: test/command.test.mjs, an installed package that imports what only the application depends on.
import { existsSync } from "node:fs";
import { join } from "node:path";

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

// The version of a package in the lock file of pixi.
export function versionOf(folder: string, name: string): string { throw new Error("This target does not have it yet: libraries.versionOf"); }

// The direct dependencies of the package in `folder`: for each one its name with its version, and its folder. Without `pixi.toml` none.
export function dependencies(folder: string, application: boolean): string[] {
    if (!existsSync(join(folder, "pixi.toml"))) return [];
    // The packages of `pixi.toml` that are Tsonic packages follow here.
    return [];
}
