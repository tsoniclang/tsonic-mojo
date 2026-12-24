import { Id } from "@base/id";
import type { PlaceId } from "@core/place";
import type { Slot, SlotId } from "@core/slot";
import { Borrow, Copy, Move, type Transfer, Write } from "@core/transfer";
import { is, type mut } from "@platform/core";
import { plainType } from "../layout/shape.js";
import { Reference, Take } from "../tree/expression.js";
import type { ExpressionId } from "./expression.js";
import { type Frame, literal, Result } from "./frame.js";
import { assign, give, taken } from "./operand.js";
import { placeValue } from "./place.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// `x^`, except for a value that is no place, and for a type whose moves nobody sees.
function moved(frame: mut<Frame>, source: Source, operation: Move): ExpressionId {
    const value = placeValue(frame, source, operation.place);
    const row = frame.link.tree.expressions.at(value);
    if (!is<Reference>(row) || plainType(source.program, source.place(operation.place).type)) return value;
    return frame.link.tree.expressions.add(new Take(value));
}

function write(frame: mut<Frame>, source: Source, variables: Variables, operation: Write): void {
    const place = source.place(operation.place);
    const root = place.root;
    if (is<Id<Slot>>(root) && place.steps.count === 0) {
        const value = taken(frame, source, operation.value);
        const late = frame.late || literal(frame.link.tree, value);
        return give(frame, source, variables, root, new Result(value, late));
    }
    const target = placeValue(frame, source, operation.place);
    const value = taken(frame, source, operation.value);
    const type = frame.link.type(place.type);
    assign(frame, target, value, type);
}

export function transfer(frame: mut<Frame>, source: Source, variables: Variables, operation: Transfer): void {
    if (is<Write>(operation)) return write(frame, source, variables, operation);
    if (is<Move>(operation)) {
        const value = moved(frame, source, operation);
        const late = frame.late;
        return give(frame, source, variables, operation.result, new Result(value, late));
    }
    // Mojo copies the values of a type that it copies by itself where a copy is needed.
    if (is<Copy>(operation)) lend(frame, source, variables, operation.place, operation.result);
    else if (is<Borrow>(operation)) lend(frame, source, variables, operation.place, operation.result);
}

function lend(frame: mut<Frame>, source: Source, variables: Variables, place: PlaceId, result: SlotId): void {
    if (source.named(result) !== null) return;
    const value = placeValue(frame, source, place);
    const late = frame.late;
    give(frame, source, variables, result, new Result(value, late));
}
