import type { ArrayBuild, ArrayFill } from "@core/build";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// `ArrayBuild` is a list of its elements, `ArrayFill` a call of `Array` with the zero value.
export function array(frame: mut<Frame>, source: Source, variables: Variables, operation: ArrayBuild | ArrayFill): void {
    frame.link.refuse("a fixed array");
}
