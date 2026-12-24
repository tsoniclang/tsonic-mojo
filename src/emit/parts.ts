import type { OperationId } from "@core/operation";
import type { Parts } from "@core/parts";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// `Unpack`, `UnpackList` and `Split`.
export function takeApart(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Parts): void {
    frame.link.refuse("taking a value apart");
}
