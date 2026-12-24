import type { Graph } from "@base/graph";
import { Id } from "@base/id";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import { type Kind, kindAtomic, kindCallable, kindInterface, kindMutex, kindSlice, kindUnion } from "@types/domains";
import type { TypeId, TypeRow } from "@types/type-rows";
import { foreign } from "./release.js";
import { onlyArm, scalar, scalarUnion } from "./union.js";

// What a loan is in Mojo.
class LoanForm implements ImplicitlyCopyable {
    readonly label: string;
    // It is a value that says everything. Otherwise it is the place itself in an input, and a pointer everywhere else.
    readonly whole: boolean;

    constructor(label: string, whole: boolean) {
        this.label = label;
        this.whole = whole;
    }

    same(other: LoanForm): boolean { return this.label === other.label; }
}

export type { LoanForm };

// The value of a number.
export const loanValue = new LoanForm("value", true);
// A slice.
export const loanView = new LoanForm("view", true);
// The two pointers of a function or an interface value.
export const loanFunction = new LoanForm("function", true);
export const loanInterface = new LoanForm("interface", true);
// `Optional` of the loan of the only arm.
export const loanMaybe = new LoanForm("maybe", true);
// A word and the tag of the arm, or three words.
export const loanUnion = new LoanForm("union", true);
export const loanWide = new LoanForm("wide", true);
export const loanPointer = new LoanForm("pointer", false);

function hidden(kind: Kind): boolean { return kind.same(kindCallable) || kind.same(kindInterface) || kind.same(kindSlice); }

function wide(program: Program, type: TypeId): boolean {
    for (let position: uint32 = 0; position < program.types.memberCount(type); position += 1) {
        if (hidden(program.types.kind(program.types.member(type, position)))) return true;
    }
    return false;
}

export function loanForm(program: Program, type: TypeId, change: boolean): LoanForm {
    const kind = program.types.kind(type);
    if (kind.same(kindSlice)) return loanView;
    if (change) return loanPointer;
    if (scalar(kind)) return loanValue;
    if (kind.same(kindCallable)) return loanFunction;
    if (kind.same(kindInterface)) return loanInterface;
    if (!kind.same(kindUnion)) return loanPointer;
    if (scalarUnion(program, type)) return loanValue;
    if (onlyArm(program, type) !== null) return loanMaybe;
    return wide(program, type) ? loanWide : loanUnion;
}

// The types of which an input for reading has to keep the address: those of a library, and those with an `Atomic` or a `Mutex`
// in place.
export class Loans {
    private kept: Uint32Vector;

    constructor(program: Program, places: Graph) {
        this.kept = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (program.types.open(type)) continue;
            const kind = program.types.kind(type);
            if (kind.same(kindAtomic) || kind.same(kindMutex) || foreign(program, type)) this.kept.replace(position, 1);
        }
        places.spread(this.kept);
    }

    keeps(type: TypeId): boolean { return this.kept.at(type.position) !== 0; }
}
