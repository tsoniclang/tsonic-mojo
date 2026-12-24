import { copyFile, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { build } from "@tsonic/host/build";
import { target } from "./target.mjs";

await build({
    ...target,
    types: new URL("../compiler/target.d.ts", import.meta.url),
    // The output of a program gets copies of the runtime files that it uses.
    async assemble(directory) {
        const source = new URL("../src/runtime/", import.meta.url), runtime = join(directory, "mojo/tsonic_runtime");
        await mkdir(runtime, { recursive: true });
        for (const name of await readdir(source)) if (name.endsWith(".mojo")) await copyFile(new URL(name, source), join(runtime, name));
    },
});
