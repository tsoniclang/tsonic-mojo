import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { move, type mut, type owned, type uint32 } from "@platform/core";
import type { TypeId } from "@types/type-rows";
import { emptyField } from "../layout/class.js";
import type { RuntimeName } from "../runtime/catalog.js";
import { type Expression, Specialize } from "../tree/expression.js";
import type { Type } from "../tree/type.js";
import { type ExpressionId, integer, invoke, invoke0, invoke1, invoke2, invoke3, named, reference, typeValue } from "./expression.js";
import type { Link } from "./link.js";
import { valueType, whichType } from "./typing.js";

// name[T](input)
export function applied(link: mut<Link>, name: RuntimeName, type: Id<Type>, input: ExpressionId): ExpressionId {
    const binding = link.runtime(name);
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const callee = link.tree.expressions.add(new Specialize(binding, run));
    return invoke1(link.tree, callee, input);
}

// name[T]()
export function appliedTo(link: mut<Link>, name: RuntimeName, type: Id<Type>): ExpressionId {
    const binding = link.runtime(name);
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const callee = link.tree.expressions.add(new Specialize(binding, run));
    const inputs = new IdList<Expression>();
    return invoke(link.tree, callee, inputs);
}

// name[T](first, second)
export function applied2(link: mut<Link>, name: RuntimeName, type: Id<Type>, first: ExpressionId, second: ExpressionId): ExpressionId {
    const binding = link.runtime(name);
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const callee = link.tree.expressions.add(new Specialize(binding, run));
    return invoke2(link.tree, callee, first, second);
}

export function runtimeCall(link: mut<Link>, name: RuntimeName, input: ExpressionId): ExpressionId {
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    return invoke1(link.tree, callee, input);
}

export function runtimeCall2(link: mut<Link>, name: RuntimeName, first: ExpressionId, second: ExpressionId): ExpressionId {
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    return invoke2(link.tree, callee, first, second);
}

export function runtimeCall3(link: mut<Link>, name: RuntimeName, first: ExpressionId, second: ExpressionId, third: ExpressionId): ExpressionId {
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    return invoke3(link.tree, callee, first, second, third);
}

export function runtimeCalls(link: mut<Link>, name: RuntimeName, inputs: IdList<Expression>): ExpressionId {
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    return invoke(link.tree, callee, inputs);
}

// Which[1](), the first input of every constructor except the first one of its class.
export function whichConstructor(link: mut<Link>, number: uint32): ExpressionId {
    const type = whichType(link, number);
    const callee = typeValue(link.tree, type);
    return invoke0(link.tree, callee);
}

// Point(x=a, y=b), an object with all its fields
export function newObject(link: mut<Link>, type: TypeId, fields: owned<IdList<Expression>>): ExpressionId {
    let inputs = move(fields);
    if (inputs.count() === 0) {
        const nothing = integer(link.tree, 0);
        inputs.append(named(link.tree, emptyField, nothing));
    }
    const form = valueType(link, type);
    const callee = typeValue(link.tree, form);
    return invoke(link.tree, callee, inputs);
}
