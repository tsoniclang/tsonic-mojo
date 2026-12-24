import type { List } from "@platform/list";
import { type ImplicitlyCopyable, move, type owned } from "@platform/core";

// A function that the caller of the output can use: its module as a path with points, its name there and in the source, and
// whether it can fail.
export class MojoExport implements ImplicitlyCopyable {
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;

    constructor(name: string, module: string, symbol: string, fails: boolean) {
        this.name = name;
        this.module = module;
        this.symbol = symbol;
        this.fails = fails;
    }
}

// What `manifest.json` says about an output, beside the versions, which only the command knows. The packages of Mojo that were
// described belong here too as soon as `libraries/describe` reads them.
export class MojoManifest {
    // Whether there is a `start.mojo`. A library has none.
    readonly start: boolean;
    readonly files: List<string>;
    readonly exports: List<MojoExport>;
    // The options of `mojo build`, without the folder.
    readonly options: List<string>;

    constructor(start: boolean, files: owned<List<string>>, exports: owned<List<MojoExport>>, options: owned<List<string>>) {
        this.start = start;
        this.files = move(files);
        this.exports = move(exports);
        this.options = move(options);
    }
}
