import { TextIndex } from "@base/text-index";
import type { mut, uint32 } from "@platform/core";
import { concat } from "../platform/format.js";
import type { RuntimeFile } from "./catalog.js";

export function runtimeModule(file: RuntimeFile): string { return concat("tsonic_runtime.", file.name); }

// The runtime files that the output needs, each once, in the order of their first use.
export class RuntimeFiles {
    private names: TextIndex;

    constructor() { this.names = new TextIndex(0xffff_ffff); }

    use(this: mut<RuntimeFiles>, file: RuntimeFile): void {
        this.names.intern(file.name);
        const needs = file.needs;
        if (needs !== null) this.names.intern(needs);
    }

    count(): uint32 { return this.names.count(); }
    at(position: uint32): string { return this.names.key(position); }
}
