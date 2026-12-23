import type { Id } from "@base/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic } from "./intrinsic.js";

// A type of Mojo without arguments.
export type TypeName = Intrinsic | Id<Binding>;

class Convention implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) { this.text = text; }
}

export type { Convention };

export const conventionRead = new Convention("");
export const conventionChange = new Convention("mut ");
export const conventionOwn = new Convention("var ");
