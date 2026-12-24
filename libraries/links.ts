// Structure only: `linkOf` is a stub.
// Owns: for each id of a description the exact function of Mojo, its parameters and the conversions of its inputs.
// Not here: which functions are used (`command/links`), the text of the call (`src/emit/library`).
// Design: LLD 06 section 7. Follow the part of libraries/describe.mjs in tsonic-js that writes steps for links. Different in Mojo: a link names one
// overload by its exact types, because Mojo chooses again in our output.
// Steps: 1. a link without parameters and conversions, which is `linkFunction` of `src/index` today; 2. `src/selection/links`: fields for the
// parameters and conversions; 3. methods and constructors; 4. overloads that would still fit equally are left out by `describe`.
// Proved by: test/libraries.test.mjs, calls of each form of `acme`.
import { DocFunction } from "./document";

export class NativeLink {
    readonly id: string;
    // For example `acme.text`.
    readonly module: string;
    // The struct of a method, or `null`.
    readonly owner: string | null;
    readonly name: string;
    // The parameters that have to be written, as Mojo writes them: `T=String`.
    readonly parameters: string[];
    // One conversion for each input, and the last one for the result. An empty text is none.
    readonly conversions: string[];

    constructor(id: string, module: string, owner: string | null, name: string, parameters: owned<string[]>, conversions: owned<string[]>) {
        this.id = id;
        this.module = module;
        this.owner = owner;
        this.name = name;
        this.parameters = move(parameters);
        this.conversions = move(conversions);
    }
}

export function linkOf(id: string, module: string, owner: string | null, row: DocFunction): NativeLink {
    throw new Error("This target does not have it yet: libraries.linkOf");
}
