import { Id } from "@base/id";
import type { Slot } from "@core/slot";
import { Borrow, Copy, Move, type Transfer, Write } from "@core/transfer";
import { type ImplicitlyCopyable, is, type mut } from "@platform/core";
import { kindNominal, kindRecord, kindString, kindPosition } from "@types/domains";
import type { TypeId } from "@types/type-rows";
import { plainType } from "../layout/shape.js";
import { onlyArm } from "../layout/union.js";
import { runtimeTakefrom, runtimeTakeOption } from "../runtime/catalog.js";
import { type Expression, Load, Member, Reference } from "../tree/expression.js";
import { receiver } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { type ExpressionId, method0, take } from "./expression.js";
import { type Frame, holding, literal, Result } from "./frame.js";
import type { Link } from "./link.js";
import { assign, give, heldAs, taken } from "./operand.js";
import { lentSpot, placeSpot, runtimeCall, type Spot } from "./place.js";
import type { Source } from "./source.js";
import { contentType } from "./typing.js";
import type { Variables } from "./variable.js";

// Whether Mojo follows what is in the place: a variable, or a field of one.
function followed(tree: Tree, value: ExpressionId): boolean {
    let row: Expression = tree.expressions.at(value);
    while (is<Member>(row)) row = tree.expressions.at(row.value);
    return is<Reference>(row);
}

// Whether the expression is a place, and not a value that was made for this use.
export function placed(tree: Tree, value: ExpressionId): boolean {
    let row: Expression = tree.expressions.at(value);
    while (is<Member>(row)) row = tree.expressions.at(row.value);
    return is<Reference>(row) || is<Load>(row);
}

// `x^`, except for a type whose moves nobody sees.
export function movedOut(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    if (plainType(link.program, type)) return value;
    return followed(link.tree, value) ? take(link.tree, value) : runtimeCall(link, runtimeTakefrom, value);
}

// What a `Move` takes out of its place.
function moved(frame: mut<Frame>, source: Source, operation: Move): ExpressionId {
    const place = source.place(operation.place);
    const root = place.root;
    const space = is<Id<Slot>>(root) && place.steps.count === 0 && source.slot(root).content.owned() ? frame.space(root) : null;
    if (space !== null) return method0(frame.link.tree, space, "take");
    const spot = placeSpot(frame, source, operation.place);
    // A temporary that is written at its use is a value already, and a loan can be used again.
    if (!spot.content.owned() || (is<Id<Slot>>(root) && place.steps.count === 0 && source.nested(root))) return spot.value;
    return movedOut(frame.link, spot.type, spot.value);
}

// A second value from a place. Mojo copies a few types by itself where it is needed.
export function copied(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    const kind = link.program.types.kind(type);
    if (plainType(link.program, type) || kind.same(kindString) || kind.same(kindPosition)) return value;
    return method0(link.tree, value, "copy");
}

function lend(frame: mut<Frame>, source: Source, operation: Borrow): ExpressionId {
    const spot = placeSpot(frame, source, operation.place);
    return lentSpot(frame.link, spot, operation.access);
}

function write(frame: mut<Frame>, source: Source, variables: Variables, operation: Write): void {
    const place = source.place(operation.place);
    const root = place.root;
    if (is<Id<Slot>>(root) && place.steps.count === 0) {
        const value = taken(frame, source, operation.value);
        const late = frame.late || literal(frame.link.tree, value);
        return give(frame, source, variables, root, new Result(value, late));
    }
    const target = placeSpot(frame, source, operation.place);
    const value = taken(frame, source, operation.value);
    put(frame, target, value);
}

// Stores a value in a place that has one. A loan is stored as what the field holds.
export function put(frame: mut<Frame>, target: Spot, value: ExpressionId): void {
    const held = heldAs(frame.link, target.type, target.content);
    const type = contentType(frame.link, target.type, target.content);
    const place = holding(frame.link, target.value, held);
    const given = holding(frame.link, value, held);
    assign(frame, place, given, type);
}

export function transfer(frame: mut<Frame>, source: Source, variables: Variables, operation: Transfer): void {
    if (is<Write>(operation)) return write(frame, source, variables, operation);
    if (is<Move>(operation)) {
        const value = moved(frame, source, operation);
        const late = frame.late;
        return give(frame, source, variables, operation.result, new Result(value, late));
    }
    if (is<Copy>(operation)) return copy(frame, source, variables, operation);
    if (!is<Borrow>(operation) || source.named(operation.result) !== null) return;
    const value = lend(frame, source, operation);
    const late = frame.late;
    give(frame, source, variables, operation.result, new Result(value, late));
}

function copy(frame: mut<Frame>, source: Source, variables: Variables, operation: Copy): void {
    if (source.named(operation.result) !== null) return;
    const spot = placeSpot(frame, source, operation.place);
    // The call that gets the copy only reads it.
    const spare = source.code.facts.spare.at(frame.current);
    const value = spare || !spot.content.owned() ? spot.value : copied(frame.link, spot.type, spot.value);
    const late = frame.late && value.same(spot.value);
    give(frame, source, variables, operation.result, new Result(value, late));
}
