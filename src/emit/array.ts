// Structure only: both functions are stubs.
// Owns: `[a, b, c]` and `new T[N]` as fixed arrays and lists.
// Not here: constants of arrays (`emit/constant`), objects (`emit/build`).
// Design: LLD 02 section 5. Follow src/emit/array.ts of tsonic-js. Different in Mojo: a fixed array is `Array[T, N]` in place and is never an
// object of its own; a list literal is `List[T]` with its elements moved in.
// Steps: 1. `elements`: the tree needs no new row, a list in brackets is `ListLiteral`; the type stands at the variable; 2. `filled`:
// `Array[T, N](fill=0)`, and `fill_with` for elements that cannot be copied by their bits.
// Proved by: arrays/build, arrays/factory, lists/build*.
import type { ArrayBuild, ArrayFill } from "@core/build";
import type { mut } from "@platform/core";
import type { ExpressionId } from "./expression.js";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";

// [a, b, c], or List[T](a, b, c)
export function elements(frame: mut<Frame>, source: Source, operation: ArrayBuild): ExpressionId {
    return frame.link.refuse("array.elements");
}

// Array[T, N](fill=0). Every element has the zero value of its type.
export function filled(frame: mut<Frame>, source: Source, operation: ArrayFill): ExpressionId {
    return frame.link.refuse("array.filled");
}
