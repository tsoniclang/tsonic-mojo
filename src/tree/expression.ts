import type { Id } from "@base/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic } from "./intrinsic.js";
import type { FloatLiteral, IntegerLiteral, TextLiteral, TruthLiteral } from "./literal.js";
import type { BinaryOperator, UnaryOperator } from "./operator.js";
import type { Run } from "./run.js";
import type { Type } from "./type.js";

export class Reference implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;

    constructor(binding: Id<Binding>) { this.binding = binding; }
}

export class Invoke implements ImplicitlyCopyable {
    readonly callee: Id<Expression>;
    readonly inputs: Run<Expression>;

    constructor(callee: Id<Expression>, inputs: Run<Expression>) {
        this.callee = callee;
        this.inputs = inputs;
    }
}

// A function with the types that it cannot find out from its inputs, such as `whole[DType.int32]`.
export class Specialize implements ImplicitlyCopyable {
    readonly callee: Id<Binding>;
    readonly inputs: Run<Type>;

    constructor(callee: Id<Binding>, inputs: Run<Type>) {
        this.callee = callee;
        this.inputs = inputs;
    }
}

export class Unary implements ImplicitlyCopyable {
    readonly operator: UnaryOperator;
    readonly operand: Id<Expression>;

    constructor(operator: UnaryOperator, operand: Id<Expression>) {
        this.operator = operator;
        this.operand = operand;
    }
}

export class Binary implements ImplicitlyCopyable {
    readonly operator: BinaryOperator;
    readonly left: Id<Expression>;
    readonly right: Id<Expression>;

    constructor(operator: BinaryOperator, left: Id<Expression>, right: Id<Expression>) {
        this.operator = operator;
        this.left = left;
        this.right = right;
    }
}

// `yes if test else no`. Mojo computes the test first.
export class Choice implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly yes: Id<Expression>;
    readonly no: Id<Expression>;

    constructor(test: Id<Expression>, yes: Id<Expression>, no: Id<Expression>) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

// `x^` moves the value out of a place.
export class Take implements ImplicitlyCopyable {
    readonly place: Id<Expression>;

    constructor(place: Id<Expression>) { this.place = place; }
}

export type Expression = Reference | Intrinsic | TextLiteral | TruthLiteral | IntegerLiteral | FloatLiteral | Invoke | Specialize
    | Unary | Binary | Choice | Take;
