import { IdList } from "@base/id-list";
import { is, type mut, type uint32 } from "@platform/core";
import { Binary, Choice, Unary } from "../tree/expression.js";
import { intrinsicStaticString } from "../tree/intrinsic.js";
import { TextLiteral, TruthLiteral } from "../tree/literal.js";
import { operatorAnd, operatorEqual, operatorNot, operatorNotEqual, operatorOr } from "../tree/operator.js";
import { Evaluate, If, type Jump, jumpBreak, type Statement, While } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { binary, type ExpressionId, invoke1, unary } from "./expression.js";
import type { Frame } from "./frame.js";

export function negated(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    const row = tree.expressions.at(value);
    if (is<Unary>(row) && row.operator.same(operatorNot)) return row.operand;
    if (is<Binary>(row)) {
        if (row.operator.same(operatorEqual)) return binary(tree, operatorNotEqual, row.left, row.right);
        if (row.operator.same(operatorNotEqual)) return binary(tree, operatorEqual, row.left, row.right);
    }
    return unary(tree, operatorNot, value);
}

// Two texts that are written in the program have no common type of their own.
function typedText(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    if (!is<TextLiteral>(tree.expressions.at(value))) return value;
    const type = tree.expressions.add(intrinsicStaticString);
    return invoke1(tree, type, value);
}

// A branch whose blocks are values. A number that is a literal has its type already.
export function choice(tree: mut<Tree>, test: ExpressionId, yes: ExpressionId, no: ExpressionId): ExpressionId {
    const first = tree.expressions.at(yes);
    const second = tree.expressions.at(no);
    if (is<TruthLiteral>(second) && !second.value) return binary(tree, operatorAnd, test, yes);
    if (is<TruthLiteral>(first) && first.value) return binary(tree, operatorOr, test, no);
    const value = is<TextLiteral>(second) ? typedText(tree, yes) : yes;
    return tree.expressions.add(new Choice(test, value, no));
}

export function branch(frame: mut<Frame>, test: ExpressionId, yes: IdList<Statement>, no: IdList<Statement>): void {
    if (yes.count() === 0 && no.count() === 0) return frame.statement(new Evaluate(test, false));
    if (yes.count() === 0) {
        const other = negated(frame.link.tree, test);
        const block = frame.link.tree.block(no);
        return frame.statement(new If(other, block, null));
    }
    const first = frame.link.tree.block(yes);
    const second = no.count() === 0 ? null : frame.link.tree.block(no);
    frame.statement(new If(test, first, second));
}

// The test of a body that begins with leaving the loop.
function headTest(tree: mut<Tree>, body: IdList<Statement>): ExpressionId | null {
    if (body.count() === 0) return null;
    const row = tree.statementAt(body.at(0));
    if (!is<If>(row) || row.no !== null || row.yes.count !== 1) return null;
    const inside = tree.statement(row.yes, 0);
    return is<Jump>(inside) && inside.same(jumpBreak) ? negated(tree, row.test) : null;
}

export function repeat(frame: mut<Frame>, body: IdList<Statement>): void {
    const test = headTest(frame.link.tree, body);
    let rest = new IdList<Statement>();
    for (let position: uint32 = test === null ? 0 : 1; position < body.count(); position += 1) rest.append(body.at(position));
    const block = frame.link.tree.block(rest);
    frame.statement(new While(test, block));
}
