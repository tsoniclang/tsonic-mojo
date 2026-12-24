import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";

// The code at the top of `step` that leads back to a point of suspension: it skips to the block with this operation.
export function resume(frame: mut<Frame>, source: Source, point: OperationId): void {
    frame.link.refuse("the way back into a task");
}
