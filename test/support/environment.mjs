// An environment as pixi makes it, in the folder of a package: Mojo, its own library, and other packages.
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const tool = process.env.TSONIC_MOJO === undefined ? null : resolve(process.env.TSONIC_MOJO);

// Where Mojo has its own library: beside an environment of pixi, or in the package of Python.
function standard() {
    const root = join(dirname(tool), "../lib"), own = join(root, "mojo/std.mojoc");
    if (existsSync(own)) return own;
    const python = readdirSync(root).find(name => name.startsWith("python"));
    return join(root, python, "site-packages/modular/lib/mojo/std.mojoc");
}

// `packages` has for each package its name, its version, what it depends on, and its folder with sources in Mojo (`mojo`) or in Tsonic (`tsonic`).
export function environment(folder, packages = [], { manifest = true } = {}) {
    const root = join(folder, ".pixi/envs/default"), libraries = join(root, "lib/mojo");
    for (const path of [join(root, "bin"), libraries, join(root, "conda-meta"), join(root, "share/tsonic")]) mkdirSync(path, { recursive: true });
    writeFileSync(join(root, "bin/mojo"), `#!/bin/sh\nexec "${tool}" "$@"\n`);
    chmodSync(join(root, "bin/mojo"), 0o755);
    const std = standard(), max = join(dirname(std), "max.mojoc");
    symlinkSync(std, join(libraries, "std.mojoc"));
    if (existsSync(max)) symlinkSync(max, join(libraries, "max.mojoc"));
    for (const { name, version, depends = [], mojo, tsonic } of packages) {
        writeFileSync(join(root, "conda-meta", `${name}-${version}-0.json`), JSON.stringify({ name, version, depends }));
        if (mojo !== undefined) cpSync(mojo, join(libraries, name), { recursive: true });
        // Install the package contents only. The client's environment can itself be below the checkout.
        if (tsonic !== undefined) for (const file of ["tsonic.json", "src"]) {
            cpSync(join(tsonic, file), join(root, "share/tsonic", name, file), { recursive: true });
        }
    }
    if (!manifest) return libraries;
    const wanted = packages.filter(row => row.direct !== false).map(row => `${row.name} = "*"\n`).join("");
    writeFileSync(join(folder, "pixi.toml"), `[workspace]\nname = "test"\n\n[dependencies]\n${wanted}`);
    return libraries;
}
