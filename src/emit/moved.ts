import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { plainType } from "../layout/shape.js";
import { dispatched } from "../layout/union.js";
import { runtimeTakefrom } from "../runtime/catalog.js";
import { type Expression, Member, Receiver, Reference } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { runtimeCall } from "./apply.js";
import { type ExpressionId, take } from "./expression.js";
import type { Link } from "./link.js";

// Whether Mojo follows what is in the place: a variable, a field of one, or one of the object that a constructor makes.
export function followed(tree: Tree, value: ExpressionId): boolean {
    let row: Expression = tree.expressions.at(value);
    while (is<Member>(row)) row = tree.expressions.at(row.value);
    return is<Reference>(row) || is<Receiver>(row);
}

// A type whose values Mojo copies like numbers, so that it knows no move of them.
export function still(program: Program, type: TypeId): boolean { return plainType(program, type) || dispatched(program.types.kind(type)); }

// `x^`, or the value out of a place that Mojo does not follow. The moves of a few types are not written.
export function movedOut(link: mut<Link>, type: TypeId, place: ExpressionId): ExpressionId {
    if (still(link.program, type)) return place;
    return followed(link.tree, place) ? take(link.tree, place) : runtimeCall(link, runtimeTakefrom, place);
}

// An open expression goes on to what takes it over. If it got a name on the way, this is the last use of it.
export function onward(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    const row = link.tree.expressions.at(value);
    if (still(link.program, type) || !is<Reference>(row)) return value;
    return link.tree.bindings.at(row.binding).wanted === null ? take(link.tree, value) : value;
}
