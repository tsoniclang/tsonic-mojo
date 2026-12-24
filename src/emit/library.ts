// Structure only: a call without conversions is written; `converted` is a stub that nothing reaches before `libraries/links` exists.
// Owns: calls of external functions, the conversions of their inputs and results, closures for a library.
// Not here: which function it is (`selection/links`, `libraries/links`), native files (`selection/native`).
// Design: LLD 06 sections 5 and 7. Follow src/emit/library.ts of tsonic-js. Different in Mojo: every conversion is a call with a type, such
// as `Int(x)`, and a function can have parameters in brackets.
// Steps: 1. a list of conversions in `FunctionLink`; 2. `converted` for `Int`, `StringSpan`, `Optional`; 3. the error of a library as our
// `Failure`; 4. functions as inputs; 5. values with a planned release.
// Proved by: test/libraries, test/programs/fault for external functions of C.
import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { Call } from "@core/call";
import type { ExternalKey } from "@core/key";
import type { OperationId } from "@core/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { runtimeAnswers } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { runtimeCalls } from "./apply.js";
import { integer, invoke, reference } from "./expression.js";
import type { Frame } from "./frame.js";
import { finish, input } from "./operand.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// A call of a function of a Mojo library, with the conversions of its inputs and its result.
export function libraryCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<Id<ExternalKey>>(target)) throw new Error("Expected a function of a library");
    const binding = frame.link.external(target);
    const callee = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    const loop = frame.loop;
    const number = frame.link.names.frames.answer(target);
    if (loop !== null && number !== null) inputs.append(loop);
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) inputs.append(input(frame, source, operation, position));
    const value = invoke(frame.link.tree, callee, inputs);
    if (number === null || loop === null) return finish(frame, source, variables, id, value);
    // answers(7, sleep(loop, ms), loop, "src/main.ts:3:5")
    let parts = new IdList<Expression>();
    parts.append(integer(frame.link.tree, number));
    parts.append(value);
    parts.append(loop);
    parts.append(frame.link.place(source.code.body.rows.operations.at(id).origin));
    const task = runtimeCalls(frame.link, runtimeAnswers, parts);
    finish(frame, source, variables, id, task);
}
