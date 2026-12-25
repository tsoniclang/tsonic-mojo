import { TextIndex } from "@base/text/text-index";
import { Error, type mut, type uint32 } from "@platform/core";
import { findUnits, sliceUnits, unitLength } from "@platform/strings";
import { concat } from "../platform/format.js";
import { filesFor, type RuntimeFile } from "./catalog.js";

export function runtimeModule(file: RuntimeFile): string { return concat("tsonic_runtime.", file.name); }

// The runtime files that the output needs, each once, in the order of their first use.
export class RuntimeFiles {
    private names: TextIndex;

    constructor() { this.names = new TextIndex(0xffff_ffff); }

    use(this: mut<RuntimeFiles>, file: RuntimeFile): void {
        if (this.names.lookup(file.name) !== null) return;
        this.names.intern(file.name);
        const needs = filesFor(file);
        let start: uint32 = 0;
        while (start < unitLength(needs)) {
            const found = findUnits(needs, " ", start);
            const end = found === null ? unitLength(needs) : found;
            const name = sliceUnits(needs, start, end);
            if (name === null) throw new Error("Split a character of a name");
            this.names.intern(name);
            start = end + 1;
        }
    }

    count(): uint32 { return this.names.count(); }
    at(position: uint32): string { return this.names.key(position); }
}
