import type { Advance, Await, Start, Yield } from "@core/control";
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// A point at which a body waits or gives an item, and the start of a task.
export function suspend(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Start | Await | Yield | Advance): void {
    frame.link.refuse("a task or a sequence");
}
