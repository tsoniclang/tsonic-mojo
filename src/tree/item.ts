import type { Id } from "@base/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Expression } from "./expression.js";
import type { Routine } from "./routine.js";
import type { Run } from "./run.js";
import type { Type } from "./type.js";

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

export class StructItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly fields: Run<StructField>;

    constructor(binding: Id<Binding>, fields: Run<StructField>) {
        this.binding = binding;
        this.fields = fields;
    }
}

export type Item = Import | FunctionItem | ConstantItem | StructItem;
