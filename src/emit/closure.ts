import type { ClosureBuild } from "@core/build";
import type { Call } from "@core/call";
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// An environment and the function value with it.
export function closure(frame: mut<Frame>, source: Source, variables: Variables, operation: ClosureBuild): void {
    frame.link.refuse("a function value");
}

// A call of a function value. If the function behind it is known, it is called directly.
export function valueCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    frame.link.refuse("a call of a function value");
}
