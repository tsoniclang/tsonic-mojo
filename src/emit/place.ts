import { Id } from "@base/id";
import { type PlaceId, TargetStep } from "@core/place";
import type { Slot, SlotId } from "@core/slot";
import { Error, is, type mut } from "@platform/core";
import type { ExpressionId } from "./expression.js";
import { reference } from "./expression.js";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";

// What is in a slot, or the place that the loan in it names.
export function slotValue(frame: mut<Frame>, source: Source, slot: SlotId): ExpressionId {
    if (source.nested(slot)) return frame.next();
    const named = source.named(slot);
    return named === null ? frame.variable(slot) : placeValue(frame, source, named);
}

export function placeValue(frame: mut<Frame>, source: Source, id: PlaceId): ExpressionId {
    const place = source.place(id);
    const root = place.root;
    const steps = place.steps;
    if (steps.count > 1) throw new Error("A place that is not written yet");
    if (steps.count === 1) {
        // The loan in an input or in a temporary stands for the place itself.
        const step = source.code.body.rows.steps.at(source.code.body.rows.pool.at(steps, 0));
        if (!is<TargetStep>(step)) throw new Error("A place that is not written yet");
    }
    if (is<Id<Slot>>(root)) return slotValue(frame, source, root);
    const binding = frame.link.constant(root);
    return reference(frame.link.tree, binding);
}
