import { Id } from "@base/id";
import type { Constant } from "@core/constant";
import type { Operand, Taken } from "@core/place";
import type { Slot, SlotId } from "@core/slot";
import { is, type mut } from "@platform/core";
import type { PassingMode, TypeId } from "@types/type-rows";
import { loanForm } from "../layout/loan.js";
import { runtimeJoin, runtimeLend } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { Load, Take } from "../tree/expression.js";
import { Assign, Evaluate, Variable } from "../tree/statement.js";
import type { Type } from "../tree/type.js";
import { constantLoan, constantValue } from "./constant.js";
import { type ExpressionId, load, method1, reference } from "./expression.js";
import { type Frame, type Held, heldChange, heldRead, heldValue, holding, Open, type Result } from "./frame.js";
import type { Link } from "./link.js";
import { placeValue, runtimeCall, slotValue } from "./place.js";
import type { Source } from "./source.js";
import { contentType } from "./typing.js";
import type { Variables } from "./variable.js";

// What an operation reads.
export function operand(frame: mut<Frame>, source: Source, value: Operand): ExpressionId {
    return is<Id<Constant>>(value) ? constantValue(frame.link, source.program, value) : placeValue(frame, source, value);
}

// What an operation takes over, or a loan that it gets.
export function taken(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    return is<Id<Constant>>(value) ? constantValue(frame.link, source.program, value) : slotValue(frame, source, value);
}

// How a slot or a field holds something of this type.
export function heldAs(link: Link, type: TypeId, content: PassingMode): Held {
    if (content.owned() || loanForm(link.program, type, content.mutable()).whole) return heldValue;
    return content.mutable() ? heldChange : heldRead;
}

// The same for a place that stores it, such as a field: a pointer for a loan of this form.
export function stored(frame: mut<Frame>, source: Source, value: Taken, type: TypeId, content: PassingMode): ExpressionId {
    if (is<Id<Constant>>(value)) return content.owned() ? constantValue(frame.link, source.program, value) : constantLoan(frame.link, source.program, value, type);
    const given = slotValue(frame, source, value);
    return holding(frame.link, given, heldAs(frame.link, type, content));
}

// The input of a call: the place itself for a loan that is a pointer everywhere else.
export function passed(frame: mut<Frame>, source: Source, value: Taken, type: TypeId, content: PassingMode): ExpressionId {
    if (is<Id<Constant>>(value)) return content.owned() ? constantValue(frame.link, source.program, value) : constantLoan(frame.link, source.program, value, type);
    const given = slotValue(frame, source, value);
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
    if (space !== null) return frame.statement(new Evaluate(method1(frame.link.tree, space, "fill", value), true));
    if (variables.beginsAt(slot, frame.current)) return declare(frame, source, slot, value);
    store(frame, slot, value, held, type);
}

function store(frame: mut<Frame>, slot: SlotId, value: ExpressionId, held: Held, type: Id<Type>): void {
    const place = frame.variable(slot);
    const target = holding(frame.link, place, held);
    const given = holding(frame.link, value, held);
    assign(frame, target, given, type);
}
