import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";

// What `close` of a frame does if the body waits at this operation: the releases of the edge `closed`, and the finalizers.
export function closeAt(frame: mut<Frame>, source: Source, point: OperationId): void {
    frame.link.refuse("closing a task");
}
