import type { Id } from "@base/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Expression } from "./expression.js";
import type { Routine } from "./routine.js";
import type { Run } from "./run.js";
import type { Convention, Type } from "./type.js";

// `module` is a path of identifiers with points between them.
export class Import implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;
    readonly binding: Id<Binding>;

    constructor(module: string, name: string, binding: Id<Binding>) {
        this.module = module;
        this.name = name;
        this.binding = binding;
    }
}

export class FunctionItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly routine: Routine;

    constructor(binding: Id<Binding>, routine: Routine) {
        this.binding = binding;
        this.routine = routine;
    }
}

export class ConstantItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;
    readonly value: Id<Expression>;

    constructor(binding: Id<Binding>, type: Id<Type>, value: Id<Expression>) {
        this.binding = binding;
        this.type = type;
        this.value = value;
    }
}

export class StructField implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: Id<Type>;

    constructor(name: string, type: Id<Type>) {
        this.name = name;
        this.type = type;
    }
}

// How Mojo copies the values of a struct.
class CopyForm implements ImplicitlyCopyable {
    // The trait of Mojo, or null if a value cannot be copied.
    readonly trait: string | null;

    constructor(trait: string | null) { this.trait = trait; }
}

export type { CopyForm };

export const copyNever = new CopyForm(null);
export const copyWritten = new CopyForm("Copyable");
export const copySilent = new CopyForm("ImplicitlyCopyable");

// What stands in the head of a struct.
export class StructForm implements ImplicitlyCopyable {
    // It contains loans for reading, or for change.
    readonly reads: boolean;
    readonly changes: boolean;
    readonly copies: CopyForm;
    // The trait of types with a planned release, or null if Mojo releases the values.
    readonly planned: Id<Binding> | null;
    // The type of the error of this release. Null if it cannot fail.
    readonly error: Id<Type> | null;

    constructor(reads: boolean, changes: boolean, copies: CopyForm, planned: Id<Binding> | null, error: Id<Type> | null) {
        this.reads = reads;
        this.changes = changes;
        this.copies = copies;
        this.planned = planned;
        this.error = error;
    }
}

// A function in a struct. Its object is no parameter of the routine.
export class Method implements ImplicitlyCopyable {
    readonly name: string;
    readonly self: Convention;
    readonly routine: Routine;

    constructor(name: string, self: Convention, routine: Routine) {
        this.name = name;
        this.self = self;
        this.routine = routine;
    }
}

// A struct without `__init__` has the constructor that takes every field.
export class StructItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly form: StructForm;
    readonly fields: Run<StructField>;
    readonly methods: Run<Method>;

    constructor(binding: Id<Binding>, form: StructForm, fields: Run<StructField>, methods: Run<Method>) {
        this.binding = binding;
        this.form = form;
        this.fields = fields;
        this.methods = methods;
    }
}

export type Item = Import | FunctionItem | ConstantItem | StructItem;
