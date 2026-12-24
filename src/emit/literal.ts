import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import { Begin, Complete } from "@core/build";
import type { OperationId, OperationRow } from "@core/operation";
import { FieldStep } from "@core/place";
import type { Slot, SlotId } from "@core/slot";
import { Write } from "@core/transfer";
import { is, type mut, type uint32 } from "@platform/core";
import type { Outline } from "@program/outline";
import type { Source } from "./source.js";

// Finds the objects that are written as one call with every field by name: `Begin`, a write of each field in the order of the
// fields, and `Complete`, with nothing between them. The object of a constructor is none.
export class Literals {
    // By operation: one for a part of such an object, and two more than the number of its fields for its `Complete`.
    private marks: Uint32Vector;

    constructor(source: Source, outline: Outline) {
        const count = source.code.body.rows.operations.count();
        this.marks = zeros(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const id = new Id<OperationRow>(position);
            const operation = source.code.body.rows.operations.at(id).operation;
            if (!is<Begin>(operation)) continue;
            const object = source.object;
            if (object === null || !operation.result.same(object)) this.object(source, outline, id, operation.result);
        }
    }

    private object(this: mut<Literals>, source: Source, outline: Outline, begin: OperationId, object: SlotId): void {
        let parts = new IdList<OperationRow>();
        let next: OperationId | null = begin;
        while (next !== null) {
            parts.append(next);
            next = outline.following(source.code.body.rows, next);
            if (next === null) return;
            const operation = source.code.body.rows.operations.at(next).operation;
            if (is<Complete>(operation) && operation.object.same(object)) break;
            if (!is<Write>(operation) || !writes(source, operation, object, parts.count() - 1)) return;
        }
        if (next === null) return;
        this.marks.replace(next.position, parts.count() + 1);
        for (let position: uint32 = 0; position < parts.count(); position += 1) this.marks.replace(parts.at(position).position, 1);
    }

    has(id: OperationId): boolean { return this.marks.at(id.position) !== 0; }

    // How many values the operation puts together, or null if it is not the end of such an object.
    fields(id: OperationId): uint32 | null {
        const mark = this.marks.at(id.position);
        return mark < 2 ? null : mark - 2;
    }
}

// Whether the operation writes this field of the object.
function writes(source: Source, operation: Write, object: SlotId, field: uint32): boolean {
    const place = source.place(operation.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || !root.same(object) || place.steps.count !== 1) return false;
    const step = source.code.body.rows.steps.at(source.code.body.rows.pool.at(place.steps, 0));
    return is<FieldStep>(step) && step.position === field;
}
