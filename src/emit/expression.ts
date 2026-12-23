import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { mut } from "@platform/core";
import type { Binding } from "../tree/binding.js";
import { Binary, type Expression, Invoke, Reference, Unary } from "../tree/expression.js";
import { TextLiteral, TruthLiteral } from "../tree/literal.js";
import type { BinaryOperator, UnaryOperator } from "../tree/operator.js";
import type { Tree } from "../tree/tree.js";

export type ExpressionId = Id<Expression>;

export function reference(tree: mut<Tree>, binding: Id<Binding>): ExpressionId { return tree.expressions.add(new Reference(binding)); }
export function text(tree: mut<Tree>, value: string): ExpressionId { return tree.expressions.add(new TextLiteral(value)); }
export function truth(tree: mut<Tree>, value: boolean): ExpressionId { return tree.expressions.add(new TruthLiteral(value)); }

export function binary(tree: mut<Tree>, operator: BinaryOperator, left: ExpressionId, right: ExpressionId): ExpressionId {
    return tree.expressions.add(new Binary(operator, left, right));
}

export function unary(tree: mut<Tree>, operator: UnaryOperator, operand: ExpressionId): ExpressionId {
    return tree.expressions.add(new Unary(operator, operand));
}

export function invoke(tree: mut<Tree>, callee: ExpressionId, inputs: IdList<Expression>): ExpressionId {
    const run = tree.expressions.run(inputs);
    return tree.expressions.add(new Invoke(callee, run));
}

export function invoke1(tree: mut<Tree>, callee: ExpressionId, input: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(input);
    return invoke(tree, callee, inputs);
}

export function invoke2(tree: mut<Tree>, callee: ExpressionId, first: ExpressionId, second: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(first);
    inputs.append(second);
    return invoke(tree, callee, inputs);
}
