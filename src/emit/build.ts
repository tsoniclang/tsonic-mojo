import type { Build } from "@core/build";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// Objects of classes and records, and everything else that is built from its parts.
export function build(frame: mut<Frame>, source: Source, variables: Variables, operation: Build): void {
    frame.link.refuse("a value that is built from parts");
}
