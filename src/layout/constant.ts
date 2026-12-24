import type { Graph } from "@base/graph";
import { Id } from "@base/id";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import { AggregateConstant, type ConstantId, FilledConstant, PatternConstant } from "@core/constant";
import type { ModuleConstantKey } from "@core/key";
import { type ImplicitlyCopyable, is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import { kindArray, kindUnion } from "@types/domains";
import type { TypeId, TypeRow } from "@types/type-rows";
import type { Boxes } from "./box.js";
import { fieldAt, ownStruct } from "./class.js";
import { plainType } from "./shape.js";
import { onlyArm } from "./union.js";

// Where a constant is.
class ConstantHome implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: ConstantHome): boolean { return this.label === other.label; }
}

export type { ConstantHome };

// Written where it is used.
export const homeInline = new ConstantHome("inline");
// A value of the module in static memory. It has only numbers inside.
export const homeStatic = new ConstantHome("static");
// In a block that the loop of the thread keeps.
export const homeKept = new ConstantHome("kept");

// The types whose bits are their whole value, so that a constant of them can stand in static memory.
export class Bits {
    private others: Uint32Vector;

    constructor(program: Program, places: Graph, boxes: Boxes) {
        this.others = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (!program.types.open(type) && !simple(program, boxes, type)) this.others.replace(position, 1);
        }
        places.spread(this.others);
    }

    has(type: TypeId): boolean { return this.others.at(type.position) === 0; }

    home(program: Program, id: ConstantId): ConstantHome {
        const row = program.rows.constants.at(id);
        if (is<AggregateConstant>(row)) return this.has(row.type) ? homeStatic : homeKept;
        if (is<FilledConstant>(row)) return this.has(row.type) ? homeStatic : homeKept;
        return is<PatternConstant>(row) ? homeKept : homeInline;
    }

    // By constant: one if it is a constant of a module that the loop keeps. A function that reads it needs the loop.
    kept(program: Program): Uint32Vector {
        let marks = zeros(program.rows.constants.count());
        for (let position: uint32 = 0; position < program.rows.moduleConstants.count(); position += 1) {
            const value = program.rows.moduleConstants.at(new Id<ModuleConstantKey>(position)).value;
            const home = this.home(program, value);
            if (home.same(homeKept)) marks.replace(value.position, 1);
        }
        return move(marks);
    }
}

// A number, a union of numbers, or a type that only has parts in place.
function simple(program: Program, boxes: Boxes, type: TypeId): boolean {
    const kind = program.types.kind(type);
    if (plainType(program, type) || kind.same(kindArray)) return true;
    if (kind.same(kindUnion)) {
        const arm = onlyArm(program, type);
        return arm !== null && !boxes.has(arm);
    }
    if (!ownStruct(program, type)) return false;
    const fields = program.rows.fieldsOf(type);
    // A type that no value of the running program has.
    if (fields === null) return false;
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        if (!fieldAt(program, type, position).content.owned()) return false;
    }
    const cleanup = program.rows.cleanup(type);
    return cleanup === null || cleanup.hook === null;
}
