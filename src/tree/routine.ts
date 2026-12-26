import type { ImplicitlyCopyable } from "@platform/core";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Outcome, Parameter } from "./type.js";

export class Routine implements ImplicitlyCopyable {
    readonly parameters: Run<Parameter>;
    readonly outcome: Outcome;
    readonly body: Block;
    // `@always_inline`: Mojo writes the body in place of each call.
    readonly inlined: boolean;

    constructor(parameters: Run<Parameter>, outcome: Outcome, body: Block, inlined: boolean) {
        this.parameters = parameters;
        this.outcome = outcome;
        this.body = body;
        this.inlined = inlined;
    }
}
