import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Begin, Complete } from "@core/operations/build";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { FieldStep } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import { Write } from "@core/operations/transfer";
import { is, type mut, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import type { Points } from "./point.js";
import type { Source } from "../frame/source.js";

// Finds the objects that are written as one call with every field by name: `Begin`, one write of each field in any order,
// and `Complete`, with nothing between them. The object of a constructor is none.
export class Literals {
    // By operation: one for a part of such an object, and two more than the number of its fields for its `Complete`.
    private marks: Uint32Vector;
    // By write: the field.
    private written: Uint32Vector;
    // By `Complete` the first write, and by write the next one.
    private rest: Uint32Vector;

    constructor(source: Source, outline: Outline, points: Points) {
        const count = source.code.body.rows.operations.count();
        this.marks = zeros(count);
        this.written = zeros(count);
        this.rest = zeros(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const id = new Id<OperationRow>(position);
            const operation = source.code.body.rows.operations.at(id).operation;
            if (!is<Begin>(operation)) continue;
            const object = source.object;
            if (object === null || !operation.result.same(object)) this.object(source, outline, points, id, operation.result);
        }
    }

    private object(this: mut<Literals>, source: Source, outline: Outline, points: Points, begin: OperationId, object: SlotId): void {
        let parts = new IdList<OperationRow>();
        let next: OperationId | null = begin;
        while (next !== null) {
            parts.append(next);
            next = outline.following(source.code.body.rows, next);
            if (next === null || points.within(next).any()) return;
            const operation = source.code.body.rows.operations.at(next).operation;
            if (is<Complete>(operation) && operation.object.same(object)) break;
            const field = is<Write>(operation) ? fieldOf(source, operation, object) : null;
            if (field === null) return;
            this.written.replace(next.position, field);
        }
        if (next === null) return;
        this.marks.replace(next.position, parts.count() + 1);
        let before = next.position;
        for (let position: uint32 = 1; position < parts.count(); position += 1) {
            const write = parts.at(position).position;
            this.rest.replace(before, write);
            before = write;
        }
        for (let position: uint32 = 0; position < parts.count(); position += 1) this.marks.replace(parts.at(position).position, 1);
    }

    has(id: OperationId): boolean { return this.marks.at(id.position) !== 0; }

    // How many values the operation puts together, or null if it is not the end of such an object.
    fields(id: OperationId): uint32 | null {
        const mark = this.marks.at(id.position);
        return mark < 2 ? null : mark - 2;
    }

    // The field that this write fills.
    field(id: OperationId): uint32 { return this.written.at(id.position); }
    // The write that comes after this one, or the first one of an object that ends here.
    next(id: OperationId): OperationId { return new Id<OperationRow>(this.rest.at(id.position)); }
}

// The field of the object that the operation writes, or null if it does something else.
function fieldOf(source: Source, operation: Write, object: SlotId): uint32 | null {
    const place = source.place(operation.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || !root.same(object) || place.steps.count !== 1) return null;
    const step = source.code.body.rows.steps.at(source.code.body.rows.pool.at(place.steps, 0));
    return is<FieldStep>(step) ? step.position : null;
}
