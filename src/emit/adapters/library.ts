import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import type { ExternalKey } from "@core/storage/key";
import type { OperationId } from "@core/operations/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";
import type { ExpressionId } from "../frame/expression.js";
import { caught, foreignCall } from "./foreign.js";
import { type Frame, Result } from "../frame/frame.js";
import { hoisted } from "../releases/handler.js";
import type { Link } from "../frame/link.js";
import { give, input } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import type { Variables } from "../slots/variable.js";

// Puts the result where it belongs. A function of a library that lends something gives the place itself.
function settle(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, value: ExpressionId): void {
    const operation = source.code.body.rows.operations.at(id).operation;
    if (!is<Call>(operation)) throw new Error("Expected a call");
    const result = operation.result;
    if (result === null || !source.completes(id)) return frame.statement(new Evaluate(value, true));
    give(frame, source, variables, result, new Result(value, false));
}

// The inputs have errors of the program. They must be computed before they leave the open expressions.
export function nativeHandler(link: Link, operation: Call): boolean {
    const target = operation.target;
    return is<Id<ExternalKey>>(target) && link.names.functions.at(target).needs.raises;
}

// A call of a function of a Mojo library or of a native file.
export function libraryCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<Id<ExternalKey>>(target)) throw new Error("Expected a function of a library");
    const link = frame.link.names.functions.at(target);
    const start = frame.written();
    let given = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) given.append(input(frame, source, operation, position));
    const at = frame.link.place(source.code.body.rows.operations.at(id).origin);
    const value = foreignCall(frame.link, frame.loop, target, given, at);
    settle(frame, source, variables, id, value);
    if (!link.needs.raises) return;
    frame.flush();
    const inside = frame.cut(start);
    const body = hoisted(frame, inside);
    const statement = caught(frame.link, body, at);
    frame.statement(statement);
}
