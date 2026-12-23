import { Id } from "@base/id";
import type { Constant } from "@core/constant";
import type { Operand, Taken } from "@core/place";
import type { SlotId } from "@core/slot";
import { is, type mut } from "@platform/core";
import { runtimeJoin } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { Take } from "../tree/expression.js";
import { Assign, Evaluate, Variable } from "../tree/statement.js";
import type { Type } from "../tree/type.js";
import { constantValue } from "./constant.js";
import { type ExpressionId, reference } from "./expression.js";
import { type Frame, Open, type Result } from "./frame.js";
import { placeValue, slotValue } from "./place.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// What an operation reads.
export function operand(frame: mut<Frame>, source: Source, value: Operand): ExpressionId {
    return is<Id<Constant>>(value) ? constantValue(frame.link, source.program, value) : placeValue(frame, source, value);
}

// What an operation takes over, or a loan that it gets.
export function taken(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    return is<Id<Constant>>(value) ? constantValue(frame.link, source.program, value) : slotValue(frame, source, value);
}

// The parts of a text are loans in objects of their own. Mojo does not let such a call write a text that a part may read.
function apart(frame: mut<Frame>, value: ExpressionId, type: Id<Type>): ExpressionId {
    if (!frame.link.calls(value, runtimeJoin)) return value;
    const binding = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(binding, type, value));
    const variable = reference(frame.link.tree, binding);
    return frame.link.tree.expressions.add(new Take(variable));
}

// Stores a value in a place that has one.
export function assign(frame: mut<Frame>, target: ExpressionId, value: ExpressionId, type: Id<Type>): void {
    const stored = apart(frame, value, type);
    frame.statement(new Assign(target, stored));
}

// Puts the result of the current operation where its slot is.
export function give(frame: mut<Frame>, source: Source, variables: Variables, slot: SlotId, result: Result): void {
    const value = result.value;
    if (source.named(slot) !== null) return;
    const type = frame.link.type(source.slot(slot).type);
    if (source.nested(slot) || variables.returned(slot)) return frame.push(new Open(value, type, result.late));
    if (!variables.read(slot)) {
        if (!result.late) frame.statement(new Evaluate(value, false));
        return;
    }
    if (variables.beginsAt(slot, frame.current)) {
        const binding = frame.link.tree.bindings.add(new Binding(source.wanted(slot)));
        frame.statement(new Variable(binding, type, value));
        frame.bind(slot, binding);
        return;
    }
    const target = frame.variable(slot);
    assign(frame, target, value, type);
}
