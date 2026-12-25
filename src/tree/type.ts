import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic, NumberName } from "./intrinsic.js";
import type { Run } from "./run.js";

// A number as an input of a type, such as the count of an array.
export class CountName implements ImplicitlyCopyable {
    readonly value: uint32;

    constructor(value: uint32) { this.value = value; }
}

// A truth value as an input of a type, such as whether counts are atomic.
export class TruthName implements ImplicitlyCopyable {
    readonly value: boolean;

    constructor(value: boolean) { this.value = value; }
}

// A text as an input of a function that is computed when the program is built.
export class TextName implements ImplicitlyCopyable {
    readonly value: string;

    constructor(value: string) { this.value = value; }
}

// A parameter of the struct in which the type stands, written `Self.r`.
class OriginName implements ImplicitlyCopyable {
    readonly name: string;
    // The trait of Mojo that it has.
    readonly bound: string;

    constructor(name: string, bound: string) {
        this.name = name;
        this.bound = bound;
    }
}

export type { OriginName };

export const originRead = new OriginName("origin_r", "ImmOrigin");
export const originChange = new OriginName("origin_m", "MutOrigin");

// A function that is computed from types when the program is built, such as the number of words of a union.
export class ComputedName implements ImplicitlyCopyable {
    readonly callee: Id<Binding>;

    constructor(callee: Id<Binding>) { this.callee = callee; }
}

// An input of a function type.
export class SignatureInput implements ImplicitlyCopyable {
    readonly convention: Convention;
    readonly type: Id<Type>;

    constructor(convention: Convention, type: Id<Type>) {
        this.convention = convention;
        this.type = type;
    }
}

// What a function gives: a value or nothing, and the type of the error if it can fail.
export class Outcome implements ImplicitlyCopyable {
    readonly value: Id<Type> | null;
    readonly error: Id<Type> | null;

    constructor(value: Id<Type> | null, error: Id<Type> | null) {
        this.value = value;
        this.error = error;
    }
}

// The type of the address of a function.
export class Signature implements ImplicitlyCopyable {
    readonly parameters: Run<SignatureInput>;
    readonly outcome: Outcome;

    constructor(parameters: Run<SignatureInput>, outcome: Outcome) {
        this.parameters = parameters;
        this.outcome = outcome;
    }
}

export type TypeName = Intrinsic | NumberName | CountName | TruthName | TextName | OriginName | ComputedName | Signature | Id<Binding>;

// A type of Mojo, such as `Int32` or `List[Int32]`. The inputs stand in brackets.
export class Type implements ImplicitlyCopyable {
    readonly name: TypeName;
    readonly inputs: Run<Type>;

    constructor(name: TypeName, inputs: Run<Type>) {
        this.name = name;
        this.inputs = inputs;
    }
}

class Convention implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) { this.text = text; }
    same(other: Convention): boolean { return this.text === other.text; }
}

export type { Convention };

export const conventionRead = new Convention("");
export const conventionChange = new Convention("mut ");
export const conventionOwn = new Convention("var ");
export const conventionMake = new Convention("out ");
// The caller names this input and all after it.
export const conventionNamed = new Convention("*, ");
export const conventionEnd = new Convention("deinit ");
// A loan for reading that keeps the address of the place. The printer writes the origin.
export const conventionPlace = new Convention("ref");
