import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { Call } from "@core/call";
import type { ExternalKey } from "@core/key";
import type { OperationId } from "@core/operation";
import type { mut, uint32 } from "@platform/core";
import type { Expression } from "../tree/expression.js";
import { invoke, reference } from "./expression.js";
import type { Frame } from "./frame.js";
import { finish, input } from "./operand.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// A call of a function of a Mojo library, with the conversions of its inputs and its result.
export function libraryCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call, target: Id<ExternalKey>): void {
    const binding = frame.link.external(target);
    const callee = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) inputs.append(input(frame, source, operation, position));
    const value = invoke(frame.link.tree, callee, inputs);
    finish(frame, source, variables, id, operation, value);
}
