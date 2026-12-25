import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Convention, Outcome, Type } from "./type.js";

export class Parameter implements ImplicitlyCopyable {
    readonly convention: Convention;
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;

    constructor(convention: Convention, binding: Id<Binding>, type: Id<Type>) {
        this.convention = convention;
        this.binding = binding;
        this.type = type;
    }
}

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
