import type { Call } from "@core/call";
import type { Find } from "@core/compute";
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// The operations of a map and of a set.
export function mapCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    frame.link.refuse("an operation of a map");
}

// One search. The result is the position of the entry, or -1.
export function find(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Find): void {
    frame.link.refuse("the search in a map");
}
