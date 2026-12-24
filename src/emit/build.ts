// Structure only: `begin` and `complete` are stubs.
// Owns: which file makes which value, and objects of classes and records.
// Not here: arrays (`emit/array`), interface values (`emit/view`), unions (`emit/union`), texts (`emit/text`), closures (`emit/closure`).
// Design: LLD 02 section 3, LLD 04 section 2. Follow src/emit/build.ts of tsonic-js. Different in Mojo: an object is complete at one point.
// `Begin` writes nothing, the writes of the fields between it and `Complete` leave their values among the open expressions or in variables,
// and `Complete` is `Point(x = a, y = b)` with every field by name. In a constructor (`source.object`) the writes go to `self.x`.
// Steps: 1. `emit/struct` for a class without a hook; 2. `complete`: the fields of `fieldRun` in their order, each `named(name, value)`; 3. a
// class without fields, which has one byte; 4. a field that `layout.boxes.at` puts into a `Box`.
// Proved by: classes/constructed-slots, records/*, classes/*.
import { ArrayBuild, ArrayFill, Begin, type Build, Complete, InterfaceBuild, Join, Widen } from "@core/build";
import { Error, is, type mut } from "@platform/core";
import { elements, filled } from "./array.js";
import { type Frame, Result } from "./frame.js";
import { give } from "./operand.js";
import type { Source } from "./source.js";
import { join } from "./text.js";
import { widen } from "./union.js";
import type { Variables } from "./variable.js";
import { view } from "./view.js";

// Nothing yet: the fields are written before the object is there.
function begin(frame: mut<Frame>, source: Source, operation: Begin): void {
    frame.link.refuse("build.begin");
}

// Point(x = a, y = b)
function complete(frame: mut<Frame>, source: Source, variables: Variables, operation: Complete): void {
    frame.link.refuse("build.complete");
}

export function build(frame: mut<Frame>, source: Source, variables: Variables, operation: Build): void {
    if (is<Begin>(operation)) return begin(frame, source, operation);
    if (is<Complete>(operation)) return complete(frame, source, variables, operation);
    if (is<Widen>(operation)) return widen(frame, source, variables, operation);
    if (is<InterfaceBuild>(operation)) return view(frame, source, variables, operation);
    if (is<Join>(operation)) {
        const text = join(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(text, false));
    }
    if (is<ArrayBuild>(operation)) {
        const list = elements(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(list, false));
    }
    if (!is<ArrayFill>(operation)) throw new Error("A body of an instance has a value of a template");
    const array = filled(frame, source, operation);
    give(frame, source, variables, operation.result, new Result(array, false));
}
