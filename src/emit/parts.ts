// Structure only: `fields`, `elements` and `halves` are stubs.
// Owns: `Unpack` (a record or a fixed array), `UnpackList` (a list with a rest) and `Split` (one slice as two).
// Not here: patterns of the source, which lowering turns into these operations.
// Design: LLD 04 section 10. Follow src/emit/parts.ts of tsonic-js. Different in Mojo: the parts are moved out of the value. A value that Mojo
// releases by itself lets its fields be moved out one by one; one with a planned release gives them with `takefrom`, and `forget` ends it.
// Steps: 1. `fields`; 2. `halves`: `splitcheck`, `firstpart`, `secondpart`; 3. `elements`: `takeelement`, `skippedof`, `tailof`,
// `spentlist`.
// Proved by: lists/parts, records/parts*, constants/patterns, slices/split*.
import type { OperationId } from "@core/operation";
import { type Parts, Unpack, UnpackList } from "@core/parts";
import type { Split } from "@core/split";
import { is, type mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// var one = value; var a = one.a^; var b = one.b^
function fields(frame: mut<Frame>, source: Source, variables: Variables, operation: Unpack): void {
    frame.link.refuse("parts.fields");
}

// takeelement(xs, 0) for each name, then tailof(xs^, width) for the rest.
function elements(frame: mut<Frame>, source: Source, variables: Variables, operation: UnpackList): void {
    frame.link.refuse("parts.elements");
}

// splitcheck(len(xs), at, place); var low = firstpart(xs, at); var high = secondpart(xs, at)
function halves(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Split): void {
    frame.link.refuse("parts.halves");
}

export function takeApart(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Parts): void {
    if (is<Unpack>(operation)) return fields(frame, source, variables, operation);
    if (is<UnpackList>(operation)) return elements(frame, source, variables, operation);
    halves(frame, source, variables, id, operation);
}
