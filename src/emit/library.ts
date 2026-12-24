import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { Call } from "@core/call";
import type { ExternalKey } from "@core/key";
import type { OperationId } from "@core/operation";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { External } from "@program/boundary";
import { numeric } from "@types/domains";
import type { TypeId } from "@types/type-rows";
import { runtimeAnswers, runtimeFailure, runtimeState } from "../runtime/catalog.js";
import { convertInt, convertNothing, convertUInt, type FunctionLink } from "../selection/links.js";
import { Binding } from "../tree/binding.js";
import { type Expression, Specialize } from "../tree/expression.js";
import { intrinsicInt, intrinsicString, intrinsicStringSpan, intrinsicUInt } from "../tree/intrinsic.js";
import { Evaluate, Handler, Protect, Raise, type Statement } from "../tree/statement.js";
import type { Type } from "../tree/type.js";
import { runtimeCall2, runtimeCalls } from "./apply.js";
import { type ExpressionId, integer, invoke, invoke1, load, member, method2, reference, typeValue } from "./expression.js";
import { type Frame, literal, Result } from "./frame.js";
import { hoisted } from "./handler.js";
import { give, input } from "./operand.js";
import type { Source } from "./source.js";
import { valueType } from "./typing.js";
import type { Variables } from "./variable.js";

// `Int(value)`, or the value itself.
function converted(frame: mut<Frame>, conversion: uint32, value: ExpressionId, type: TypeId): ExpressionId {
    if (conversion === convertNothing) {
        // A literal has a type of its own in Mojo, with which another overload could fit.
        if (!literal(frame.link.tree, value) || numeric(frame.link.program.types.kind(type)) === null) return value;
        const own = valueType(frame.link, type);
        return ofType(frame, own, value);
    }
    const name = conversion === convertInt ? intrinsicInt : conversion === convertUInt ? intrinsicUInt : intrinsicStringSpan;
    const wanted = frame.link.plain(name);
    return ofType(frame, wanted, value);
}

function ofType(frame: mut<Frame>, type: Id<Type>, value: ExpressionId): ExpressionId {
    const callee = typeValue(frame.link.tree, type);
    return invoke1(frame.link.tree, callee, value);
}

// loop.keep(12, state[Counts])[]
function stateOf(frame: mut<Frame>, loop: ExpressionId, link: FunctionLink, name: string): ExpressionId {
    const position = frame.link.program.rows.moduleConstants.count() + frame.link.names.functions.state(link.module, name);
    const number = integer(frame.link.tree, position);
    const struct = frame.link.library(link.module, name);
    let types = new IdList<Type>();
    types.append(frame.link.plain(struct));
    const run = frame.link.tree.types.run(types);
    const maker = frame.link.runtime(runtimeState);
    const make = frame.link.tree.expressions.add(new Specialize(maker, run));
    const pointer = method2(frame.link.tree, loop, "keep", number, make);
    return load(frame.link.tree, pointer, true);
}

// What is called: a function, a struct that is made, a method of an object, or a function of a struct.
function called(frame: mut<Frame>, link: FunctionLink, object: ExpressionId | null): ExpressionId {
    const owner = link.owner;
    if (object !== null) return member(frame.link.tree, object, link.name);
    const binding = frame.link.library(link.module, owner ?? link.name);
    const callee = reference(frame.link.tree, binding);
    return owner === null || link.name === "__init__" ? callee : member(frame.link.tree, callee, link.name);
}

// The call with its conversions, the loop and the state.
function calling(frame: mut<Frame>, source: Source, operation: Call, external: External, link: FunctionLink): ExpressionId {
    let inputs = new IdList<Expression>();
    const loop = frame.loop;
    if (link.needs.looped && loop !== null) inputs.append(loop);
    const state = link.needs.state;
    if (state !== null && loop !== null) inputs.append(stateOf(frame, loop, link, state));
    let object: ExpressionId | null = null;
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        const value = input(frame, source, operation, position);
        if (position === 0 && external.signature.receiver) {
            object = value;
            continue;
        }
        const row = source.program.rows.inputs.at(source.program.rows.pool.at(external.signature.inputs, position));
        const conversion = frame.link.names.functions.conversion(link, position);
        inputs.append(converted(frame, conversion, value, row.type));
    }
    const callee = called(frame, link, object);
    return invoke(frame.link.tree, callee, inputs);
}

// The result as the program has it: a task for a result that comes later, `Int64(…)` for an `Int`.
function answered(frame: mut<Frame>, source: Source, id: OperationId, external: External, value: ExpressionId): ExpressionId {
    const operation = source.code.body.rows.operations.at(id);
    if (!is<Call>(operation.operation)) throw new Error("Expected a call");
    const target = operation.operation.target;
    if (!is<Id<ExternalKey>>(target)) throw new Error("Expected a function of a library");
    const number = frame.link.names.frames.answer(target);
    const loop = frame.loop;
    if (number !== null && loop !== null) {
        // answers(7, sleep(loop, ms), loop, "src/main.ts:3:5")
        let parts = new IdList<Expression>();
        parts.append(integer(frame.link.tree, number));
        parts.append(value);
        parts.append(loop);
        parts.append(frame.link.place(operation.origin));
        return runtimeCalls(frame.link, runtimeAnswers, parts);
    }
    const link = frame.link.names.functions.at(target);
    if (frame.link.names.functions.conversion(link, external.signature.inputs.count) === convertNothing) return value;
    const own = valueType(frame.link, external.signature.result);
    return ofType(frame, own, value);
}

// Puts the result where it belongs. A function of a library that lends something gives the place itself.
function settle(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, value: ExpressionId): void {
    const operation = source.code.body.rows.operations.at(id).operation;
    if (!is<Call>(operation)) throw new Error("Expected a call");
    const result = operation.result;
    if (result === null || !source.completes(id)) return frame.statement(new Evaluate(value, true));
    give(frame, source, variables, result, new Result(value, false));
}

// try: body, except error: raise Failure(String(error), "src/main.ts:3:5")
function caught(frame: mut<Frame>, body: IdList<Statement>, place: ExpressionId): void {
    const error = frame.link.tree.bindings.add(new Binding("error"));
    const given = reference(frame.link.tree, error);
    const string = frame.link.plain(intrinsicString);
    const text = ofType(frame, string, given);
    const failure = runtimeCall2(frame.link, runtimeFailure, text, place);
    let rest = new IdList<Statement>();
    rest.append(frame.link.tree.addStatement(new Raise(failure)));
    const handled = frame.link.tree.block(rest);
    const block = frame.link.tree.block(body);
    frame.statement(new Protect(block, new Handler(error, handled), null));
}

// A call of a function of a Mojo library or of a native file.
export function libraryCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<Id<ExternalKey>>(target)) throw new Error("Expected a function of a library");
    const external: borrow<External> = source.program.rows.externals.at(target);
    const link = frame.link.names.functions.at(target);
    // What is computed so far has errors of the program.
    if (link.needs.raises) frame.flush();
    const start = frame.written();
    const value = calling(frame, source, operation, external, link);
    const result = answered(frame, source, id, external, value);
    settle(frame, source, variables, id, result);
    if (!link.needs.raises) return;
    frame.flush();
    const inside = frame.cut(start);
    const body = hoisted(frame, inside);
    const at = frame.link.place(source.code.body.rows.operations.at(id).origin);
    caught(frame, body, at);
}
