import { Id } from "@base/id";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { uint32 } from "@platform/core";
import type { Reached } from "@program/callers";
import type { Program } from "@program/program";
import { kindArray, kindGuard, kindList, kindMap, kindShared } from "@types/domains";
import type { TypeId, TypeRow } from "@types/type-rows";
import { ownStruct } from "./class.js";
import type { Releasing } from "./release.js";
import { dispatched, onlyArm } from "./union.js";

// The type of the values in a container that the runtime releases one by one, or null.
export function insideOf(program: Program, type: TypeId): TypeId | null {
    const arm = onlyArm(program, type);
    if (arm !== null) return arm;
    const kind = program.types.kind(type);
    if (kind.same(kindMap)) return program.types.argument(type, 1);
    return kind.same(kindList) || kind.same(kindArray) || kind.same(kindShared) ? program.types.argument(type, 0) : null;
}

// The types that are released by steps: because their depth is not limited, because they are containers in containers, or
// because they are containers of values whose release needs the loop. All others have a release that is called.
export class Steps {
    // By type: its number, or zero.
    private numbers: Uint32Vector;
    private last: uint32;

    // `tasks` and `kept` say what needs the loop.
    constructor(program: Program, releasing: Releasing, tasks: Reached, kept: Reached) {
        this.numbers = zeros(program.types.count());
        this.last = 0;
        let marks = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (program.types.open(type) || !releasing.has(type)) continue;
            const inside = insideOf(program, type);
            if (releasing.group(type) !== null) marks.replace(position, 1);
            else if (inside !== null && releasing.has(inside) && (tasks.release(inside) || kept.release(inside) || !called(program, releasing, inside))) {
                marks.replace(position, 1);
                marks.replace(inside.position, 1);
            }
        }
        for (let position: uint32 = 0; position < marks.count(); position += 1) {
            if (marks.at(position) === 0) continue;
            this.last += 1;
            this.numbers.replace(position, this.last);
        }
    }

    // Null for a type whose release is a call.
    at(type: TypeId): uint32 | null {
        const number = this.numbers.at(type.position);
        return number === 0 ? null : number;
    }

    any(): boolean { return this.last !== 0; }
}

// Whether a value has a function `release`.
function called(program: Program, releasing: Releasing, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return releasing.group(type) === null && (ownStruct(program, type) || dispatched(kind) || kind.same(kindGuard));
}
