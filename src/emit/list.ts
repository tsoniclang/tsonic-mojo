import type { Call } from "@core/call";
import type { Bound } from "@core/compute";
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// `count`, `add`, `pop`, `remove`, `exchange`, `clear`, `reserve`, `resize`, `part`.
export function listCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    frame.link.refuse("an operation of a list");
}

// The check of an index.
export function bound(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Bound): void {
    frame.link.refuse("the check of an index");
}
