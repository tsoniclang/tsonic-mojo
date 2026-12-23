import type { Id } from "@base/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Convention, TypeName } from "./type.js";

export class Parameter implements ImplicitlyCopyable {
    readonly convention: Convention;
    readonly binding: Id<Binding>;
    readonly type: TypeName;

    constructor(convention: Convention, binding: Id<Binding>, type: TypeName) {
        this.convention = convention;
        this.binding = binding;
        this.type = type;
    }
}

// What a function gives: a value or nothing, and the type of the error if it can fail.
export class Outcome implements ImplicitlyCopyable {
    readonly value: TypeName | null;
    readonly error: TypeName | null;

    constructor(value: TypeName | null, error: TypeName | null) {
        this.value = value;
        this.error = error;
    }
}

export class Routine implements ImplicitlyCopyable {
    readonly parameters: Run<Parameter>;
    readonly outcome: Outcome;
    readonly body: Block;

    constructor(parameters: Run<Parameter>, outcome: Outcome, body: Block) {
        this.parameters = parameters;
        this.outcome = outcome;
        this.body = body;
    }
}
