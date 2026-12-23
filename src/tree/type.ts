import type { Id } from "@base/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic, NumberName } from "./intrinsic.js";
import type { Run } from "./run.js";

// A type of Mojo, such as `Int32` or `List[Int32]`. The inputs stand in brackets.
export class Type implements ImplicitlyCopyable {
    readonly name: Intrinsic | NumberName | Id<Binding>;
    readonly inputs: Run<Type>;

    constructor(name: Intrinsic | NumberName | Id<Binding>, inputs: Run<Type>) {
        this.name = name;
        this.inputs = inputs;
    }
}

class Convention implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) { this.text = text; }
}

export type { Convention };

export const conventionRead = new Convention("");
export const conventionChange = new Convention("mut ");
export const conventionOwn = new Convention("var ");
