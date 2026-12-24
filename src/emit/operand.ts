import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { Constant, ConstantId } from "@core/constant";
import type { Call } from "@core/call";
import type { OperationId } from "@core/operation";
import type { Operand, Taken } from "@core/place";
import type { SlotId } from "@core/slot";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import type { PassingMode, TypeId } from "@types/type-rows";
import { loanForm } from "../layout/loan.js";
import { plainType } from "../layout/shape.js";
import { runtimeJoin, runtimeLend, type RuntimeName, runtimeTakefrom } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { type Expression, Load, Member, Receiver, Reference, Take } from "../tree/expression.js";
import { Assign, Evaluate, Variable } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Type } from "../tree/type.js";
import { constantValue } from "./constant.js";
import { type ExpressionId, invoke, load, method0, method1, reference, take } from "./expression.js";
import { behind, type Frame, type Held, heldChange, heldRead, heldValue, holding, Open, Result } from "./frame.js";
import type { Link } from "./link.js";
import { placeValue, runtimeCall, slotValue } from "./place.js";
import type { Source } from "./source.js";
import { contentType } from "./typing.js";
import type { Variables } from "./variable.js";

// What an operation reads.
export function operand(frame: mut<Frame>, source: Source, value: Operand): ExpressionId {
    return is<Id<Constant>>(value) ? constantValue(frame.link, source.program, value) : placeValue(frame, source, value);
}

// Whether Mojo follows what is in the place: a variable, a field of one, or one of the object that a constructor makes.
export function followed(tree: Tree, value: ExpressionId): boolean {
    let row: Expression = tree.expressions.at(value);
    while (is<Member>(row)) row = tree.expressions.at(row.value);
    return is<Reference>(row) || is<Receiver>(row);
}

// `x^`, or the value out of a place that Mojo does not follow. The moves of a few types are not written.
export function movedOut(link: mut<Link>, type: TypeId, place: ExpressionId): ExpressionId {
    if (plainType(link.program, type)) return place;
    return followed(link.tree, place) ? take(link.tree, place) : runtimeCall(link, runtimeTakefrom, place);
}

// An open expression goes on to what takes it over. If it got a name on the way, this is the last use of it.
export function onward(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    const row = link.tree.expressions.at(value);
    if (plainType(link.program, type) || !is<Reference>(row)) return value;
    return link.tree.bindings.at(row.binding).wanted === null ? take(link.tree, value) : value;
}

// The owner in a slot, which is empty afterwards. A loan can be used again.
export function whole(frame: mut<Frame>, source: Source, slot: SlotId): ExpressionId {
    const row = source.slot(slot);
    if (!row.content.owned()) return slotValue(frame, source, slot);
    if (source.nested(slot)) {
        const value = frame.next();
        return onward(frame.link, row.type, value);
    }
    const space = frame.space(slot);
    if (space !== null) return method0(frame.link.tree, space, "take");
    const variable = frame.variable(slot);
    return movedOut(frame.link, row.type, variable);
}

// What an operation takes over, or a loan that it gets.
export function taken(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    return is<Id<Constant>>(value) ? constantValue(frame.link, source.program, value) : whole(frame, source, value);
}

// How a slot or a field holds something of this type.
export function heldAs(link: Link, type: TypeId, content: PassingMode): Held {
    if (content.owned() || loanForm(link.program, type, content.mutable()).whole) return heldValue;
    return content.mutable() ? heldChange : heldRead;
}

// A constant as a loan of this type. A number is its own loan, and a text without an owner is a loan of static memory.
function constantLoan(link: mut<Link>, program: Program, id: ConstantId, type: TypeId): ExpressionId {
    if (loanForm(program, type, false).whole) return constantValue(link, program, id);
    const value = constantValue(link, program, id);
    const pointer = runtimeCall(link, runtimeLend, value);
    return load(link.tree, pointer, false);
}

// The same for a place that stores it, such as a field: a pointer for a loan of this form.
export function stored(frame: mut<Frame>, source: Source, value: Taken, type: TypeId, content: PassingMode): ExpressionId {
    if (is<Id<Constant>>(value)) return content.owned() ? constantValue(frame.link, source.program, value) : constantLoan(frame.link, source.program, value, type);
    const given = whole(frame, source, value);
    const held = heldAs(frame.link, type, content);
    return holding(frame.link, given, held);
}

// The input of a call: the place itself for a loan that is a pointer everywhere else.
export function passed(frame: mut<Frame>, source: Source, value: Taken, type: TypeId, content: PassingMode): ExpressionId {
    if (is<Id<Constant>>(value)) return content.owned() ? constantValue(frame.link, source.program, value) : constantLoan(frame.link, source.program, value, type);
    const given = content.owned() ? whole(frame, source, value) : slotValue(frame, source, value);
    if (!content.read() || !frame.link.layout.loans.keeps(type) || is<Load>(frame.link.tree.expressions.at(given))) return given;
    // A type whose address the input keeps.
    const pointer = runtimeCall(frame.link, runtimeLend, given);
    return load(frame.link.tree, pointer, false);
}

// The parts of a text are loans in objects of their own. Mojo does not let such a call write a text that a part may read.
function apart(frame: mut<Frame>, value: ExpressionId, type: Id<Type>): ExpressionId {
    if (!frame.link.calls(value, runtimeJoin)) return value;
    const variable = frame.keep(value, type);
    return frame.link.tree.expressions.add(new Take(variable));
}

// Stores a value in a place that has one.
export function assign(frame: mut<Frame>, target: ExpressionId, value: ExpressionId, type: Id<Type>): void {
    const given = apart(frame, value, type);
    frame.statement(new Assign(target, given));
}

// Declares the variable of a slot with its first value, or without one.
export function declare(frame: mut<Frame>, source: Source, slot: SlotId, value: ExpressionId | null): void {
    const row = source.slot(slot);
    const type = contentType(frame.link, row.type, row.content);
    const held = heldAs(frame.link, row.type, row.content);
    const binding = frame.link.tree.bindings.add(new Binding(source.wanted(slot)));
    const first = value === null ? null : holding(frame.link, value, held);
    frame.statement(new Variable(binding, type, first));
    frame.bind(slot, binding, held);
}

// Puts the result of the current operation where its slot is.
export function give(frame: mut<Frame>, source: Source, variables: Variables, slot: SlotId, result: Result): void {
    const value = result.value;
    if (source.named(slot) !== null || frame.link.refused()) return;
    const row = source.slot(slot);
    const type = contentType(frame.link, row.type, row.content);
    const held = heldAs(frame.link, row.type, row.content);
    if (source.nested(slot) || variables.returned(slot)) return frame.push(new Open(value, type, held, result.late));
    if (!variables.read(slot)) {
        if (!result.late) frame.statement(new Evaluate(value, false));
        return;
    }
    const space = frame.space(slot);
    if (space !== null) {
        const filled = method1(frame.link.tree, space, "fill", value);
        return frame.statement(new Evaluate(filled, true));
    }
    if (variables.beginsAt(slot, frame.current)) return declare(frame, source, slot, value);
    store(frame, slot, value, held, type);
}

function store(frame: mut<Frame>, slot: SlotId, value: ExpressionId, held: Held, type: Id<Type>): void {
    const place = frame.variable(slot);
    const target = holding(frame.link, place, held);
    const given = holding(frame.link, value, held);
    assign(frame, target, given, type);
}

// Puts the result of a call where it belongs. Nothing goes on after a function that never returns.
export function finish(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, value: ExpressionId): void {
    const operation = source.code.body.rows.operations.at(id).operation;
    if (!is<Call>(operation)) throw new Error("Expected a call");
    const result = operation.result;
    if (result === null || !source.completes(id)) return frame.statement(new Evaluate(value, true));
    // A function gives the pointer of a loan, and everything else uses the place behind it.
    const row = source.slot(result);
    const held = heldAs(frame.link, row.type, row.content);
    const place = behind(frame.link.tree, value, held);
    give(frame, source, variables, result, new Result(place, false));
}

// The input of a call at this position.
export function input(frame: mut<Frame>, source: Source, operation: Call, position: uint32): ExpressionId {
    const value = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
    return taken(frame, source, value);
}

// A call of a function of the runtime that takes the inputs in their order, and the place in the source if it can fail.
export function plainCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, name: RuntimeName): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) inputs.append(input(frame, source, operation, position));
    if (name.placed) inputs.append(frame.link.place(source.code.body.rows.operations.at(id).origin));
    const binding = frame.link.runtime(name);
    const callee = reference(frame.link.tree, binding);
    return invoke(frame.link.tree, callee, inputs);
}

// The type of the program of an input.
export function inputType(source: Source, operation: Call, position: uint32): TypeId {
    const value = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
    if (is<Id<Constant>>(value)) throw new Error("Expected a value with a slot");
    return source.slot(value).type;
}
