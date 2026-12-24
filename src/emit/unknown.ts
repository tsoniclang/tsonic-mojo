// Structure only: every operation is a stub.
// Owns: the calls for `Unknown.from` and the questions to an `Unknown`.
// Not here: how an `Unknown` is stored (`runtime/unknown`, which is a signature too), values of a library (`emit/library`).
// Design: LLD 02 section 2 (the row `Unknown`), LLD 06 section 10. Follow src/emit/unknown.ts of tsonic-js. Different in Mojo: an
// `Unknown` is a struct with a tag; there is no value of any type to test.
// Steps: 1. the functions of `runtime/unknown`; 2. all five here, each is one call; 3. a handle inside, with slice 10.
// Proved by: unknown/values.
import { BuiltInTarget, type Call } from "@core/call";
import type { OperationId } from "@core/operation";
import { Error, is, type mut } from "@platform/core";
import { builtAsNumber, builtAsText, builtAsTruth, type BuiltIn, builtIsAbsent, builtUnknown } from "@types/operations";
import type { ExpressionId } from "./expression.js";
import type { Frame } from "./frame.js";
import { finish } from "./operand.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// `textvalue(x)`, `truthvalue(x)`, `numbervalue(x)` or `absentvalue()`, by the type of the input.
function make(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("unknown.make");
}

// `unknowntext(x)`, an `Optional[String]`.
function asText(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("unknown.asText");
}

// `unknowntruth(x)`.
function asTruth(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("unknown.asTruth");
}

// `unknownnumber[T](x)`, with the number type of the result.
function asNumber(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("unknown.asNumber");
}

// `unknownabsent(x)`.
function isAbsent(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("unknown.isAbsent");
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    if (built.same(builtUnknown)) return make(frame, source, id, operation);
    if (built.same(builtAsText)) return asText(frame, source, id, operation);
    if (built.same(builtAsTruth)) return asTruth(frame, source, id, operation);
    if (built.same(builtAsNumber)) return asNumber(frame, source, id, operation);
    if (built.same(builtIsAbsent)) return isAbsent(frame, source, id, operation);
    throw new Error("An operation that does not belong here");
}

// An operation of `Unknown`.
export function unknownCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of the language");
    const value = valueOf(frame, source, id, operation, target.operation);
    finish(frame, source, variables, id, operation, value);
}
