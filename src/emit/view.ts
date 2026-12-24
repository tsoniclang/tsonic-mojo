import type { InterfaceBuild } from "@core/build";
import type { Call } from "@core/call";
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// An owned interface value, or a loan of one.
export function view(frame: mut<Frame>, source: Source, variables: Variables, operation: InterfaceBuild): void {
    frame.link.refuse("an interface value");
}

// A call through the table of an interface.
export function viewCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    frame.link.refuse("a call of an interface");
}
