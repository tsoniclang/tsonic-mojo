import type { Call } from "@core/call";
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// The operations of `Shared`, `Weak`, `Atomic`, `Mutex` and `Error`.
export function resourceCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    frame.link.refuse("an operation of Shared, Atomic or Mutex");
}
