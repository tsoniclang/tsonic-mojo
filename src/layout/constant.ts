import { Id } from "@base/id";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import { AbsentConstant, AggregateConstant, type Constant, type ConstantId, FilledConstant, ScalarConstant } from "@core/constant";
import { type ImplicitlyCopyable, is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/program";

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

// Whether the bits of the constant are its whole value.
function plain(program: Program, id: ConstantId): boolean {
    const row = program.rows.constants.at(id);
    if (is<ScalarConstant>(row) || is<AbsentConstant>(row)) return true;
    if (is<AggregateConstant>(row)) {
        for (let position: uint32 = 0; position < row.components.count; position += 1) {
            if (!plain(program, program.rows.pool.at(row.components, position))) return false;
        }
        return true;
    }
    if (!is<FilledConstant>(row)) return false;
    for (let position: uint32 = 0; position < row.changes.count; position += 1) {
        if (!plain(program, program.rows.changes.at(program.rows.pool.at(row.changes, position)).value)) return false;
    }
    return true;
}

// A text that is lent for longer than a call is kept by the loop too. `emit/constant` sees that at the loan.
export function constantHome(program: Program, id: ConstantId): ConstantHome {
    const row = program.rows.constants.at(id);
    if (!is<AggregateConstant>(row) && !is<FilledConstant>(row)) return homeInline;
    return plain(program, id) ? homeStatic : homeKept;
}

// By constant: one if the loop keeps it. A function that reads it needs the loop.
export function keptConstants(program: Program): Uint32Vector {
    let marks = zeros(program.rows.constants.count());
    for (let position: uint32 = 0; position < marks.count(); position += 1) {
        const id = new Id<Constant>(position);
        if (constantHome(program, id).same(homeKept)) marks.replace(position, 1);
    }
    return move(marks);
}
