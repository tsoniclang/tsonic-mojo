import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { BuiltInTarget, type Call } from "@core/call";
import type { ExternalKey, InstanceKey } from "@core/key";
import type { OperationId } from "@core/operation";
import { builtError } from "@types/operations";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { runtimeFailure } from "../runtime/catalog.js";
import type { Binding } from "../tree/binding.js";
import type { Expression } from "../tree/expression.js";
import { Evaluate } from "../tree/statement.js";
import { invoke, reference } from "./expression.js";
import { type Frame, Result } from "./frame.js";
import { give, taken } from "./operand.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

function callee(frame: mut<Frame>, operation: Call): Id<Binding> {
    const target = operation.target;
    if (is<Id<InstanceKey>>(target)) return frame.link.instance(target);
    if (is<Id<ExternalKey>>(target)) return frame.link.external(target);
    // Failure(text, place)
    if (is<BuiltInTarget>(target) && target.operation.same(builtError)) return frame.link.runtime(runtimeFailure);
    throw new Error("A call that is not written yet");
}

export function call(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const binding = callee(frame, operation);
    const target = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        const input = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
        inputs.append(taken(frame, source, input));
    }
    if (is<BuiltInTarget>(operation.target)) inputs.append(frame.link.place(source.code.body.rows.operations.at(id).origin));
    const value = invoke(frame.link.tree, target, inputs);
    const result = operation.result;
    // Nothing goes on after a function that never returns.
    if (result === null || !source.completes(id)) frame.statement(new Evaluate(value, true));
    else give(frame, source, variables, result, new Result(value, false));
}
