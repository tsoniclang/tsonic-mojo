import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Block } from "./block.js";
import type { Expression } from "./expression.js";
import type { Type } from "./type.js";

// `used` is false if the expression has a value that nothing needs. Mojo wants to see that in the text.
export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly used: boolean;

    constructor(value: Id<Expression>, used: boolean) {
        this.value = value;
        this.used = used;
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;
    readonly value: Id<Expression> | null;

    constructor(binding: Id<Binding>, type: Id<Type>, value: Id<Expression> | null) {
        this.binding = binding;
        this.type = type;
        this.value = value;
    }
}

export class Assign implements ImplicitlyCopyable {
    readonly target: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(target: Id<Expression>, value: Id<Expression>) {
        this.target = target;
        this.value = value;
    }
}

export class Return implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null) { this.value = value; }
}

export class Raise implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) { this.value = value; }
}

export class If implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block | null;

    constructor(test: Id<Expression>, yes: Block, no: Block | null) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

// Without a test the loop ends only with `break`.
export class While implements ImplicitlyCopyable {
    readonly test: Id<Expression> | null;
    readonly body: Block;

    constructor(test: Id<Expression> | null, body: Block) {
        this.test = test;
        this.body = body;
    }
}

// What gets an error, under the name of `error`.
export class Handler implements ImplicitlyCopyable {
    readonly error: Id<Binding>;
    readonly body: Block;

    constructor(error: Id<Binding>, body: Block) {
        this.error = error;
        this.body = body;
    }
}

// `try` with `except`, with `finally`, or with both.
export class Protect implements ImplicitlyCopyable {
    readonly body: Block;
    readonly handler: Handler | null;
    readonly finalizer: Block | null;

    constructor(body: Block, handler: Handler | null, finalizer: Block | null) {
        this.body = body;
        this.handler = handler;
        this.finalizer = finalizer;
    }
}

// The build ends with the message if the user did not define the name with `-D`. `defined` is the function of Mojo that tells.
export class Requirement implements ImplicitlyCopyable {
    readonly defined: Id<Binding>;
    readonly name: string;
    readonly message: string;

    constructor(defined: Id<Binding>, name: string, message: string) {
        this.defined = defined;
        this.name = name;
        this.message = message;
    }
}

class Jump implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) { this.text = text; }
    same(other: Jump): boolean { return this.text === other.text; }
}

export type { Jump };

// Both belong to the innermost loop. Mojo has no labels.
export const jumpBreak = new Jump("break");
export const jumpContinue = new Jump("continue");

export type Statement = Evaluate | Variable | Assign | Return | Raise | If | While | Protect | Requirement
    | Jump;
