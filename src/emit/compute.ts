import type { Id } from "@base/id";
import { Arithmetic, Bound, Compare, type Compute, Convert, Find, Not, OpenCompute, Test, Unary } from "@core/compute";
import type { OperationId } from "@core/operation";
import type { SlotId } from "@core/slot";
import { NumericDomain } from "@names/standard";
import { Error, is, type mut } from "@platform/core";
import { compareIdentity, compareText, compareTruth, NumericOperation, PlainSubject } from "@types/operators";
import { runtimeSameobject } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { intrinsicStaticString } from "../tree/intrinsic.js";
import { type BinaryOperator, operatorEqual } from "../tree/operator.js";
import { runtimeCall2 } from "./apply.js";
import { negated } from "./control.js";
import { binary, type ExpressionId, invoke1 } from "./expression.js";
import { type Frame, literal, Result } from "./frame.js";
import type { Link } from "./link.js";
import { bound } from "./list.js";
import { find } from "./map.js";
import { arithmetic, convert, operands, relation, single } from "./number.js";
import { give, operand } from "./operand.js";
import type { Source } from "./source.js";
import { test } from "./union.js";
import type { Variables } from "./variable.js";

// Where a failure of the operation says that it was, or null if it cannot fail.
function placeOf(frame: mut<Frame>, source: Source, id: OperationId, fails: boolean): Id<Expression> | null {
    return fails ? frame.link.place(source.code.body.rows.operations.at(id).origin) : null;
}

// `sameobject(a, b)`, whether two loans are of one object.
function identical(link: mut<Link>, operator: BinaryOperator, left: ExpressionId, right: ExpressionId): ExpressionId {
    const same = runtimeCall2(link, runtimeSameobject, left, right);
    return operator.text === operatorEqual.text ? same : negated(link.tree, same);
}

function compared(frame: mut<Frame>, source: Source, operation: Compare): ExpressionId {
    const subject = operation.subject;
    const left = operand(frame, source, operation.left);
    const right = operand(frame, source, operation.right);
    const operator = relation(operation.relation);
    if (is<NumericDomain>(subject)) return operands(frame.link, subject, operator, left, right);
    if (is<PlainSubject>(subject) && subject.same(compareIdentity)) return identical(frame.link, operator, left, right);
    if (is<PlainSubject>(subject) && !subject.same(compareText) && !subject.same(compareTruth)) {
        return frame.link.refuse("a comparison of these values");
    }
    if (!subject.same(compareText) || !literal(frame.link.tree, left) || !literal(frame.link.tree, right)) {
        return binary(frame.link.tree, operator, left, right);
    }
    const type = frame.link.tree.expressions.add(intrinsicStaticString);
    const first = invoke1(frame.link.tree, type, left);
    return binary(frame.link.tree, operator, first, right);
}

export function compute(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Compute): void {
    if (is<OpenCompute>(operation)) throw new Error("A body of an instance has an operation of a template");
    if (is<Bound>(operation)) return bound(frame, source, id, operation);
    if (is<Test>(operation)) return test(frame, source, variables, operation);
    if (is<Find>(operation)) return find(frame, source, variables, id, operation);
    simple(frame, source, variables, id, operation);
}

function simple(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Arithmetic | Unary | Compare | Not | Convert): void {
    // A conversion that changes nothing is the place itself.
    const same = is<Convert>(operation) && operation.from.same(operation.to);
    const value = valueOf(frame, source, id, operation);
    const late = same && frame.late;
    give(frame, source, variables, resultSlot(operation), new Result(value, late));
}

function resultSlot(operation: Arithmetic | Unary | Compare | Not | Convert): SlotId {
    if (is<Arithmetic>(operation)) return operation.result;
    if (is<Unary>(operation)) return operation.result;
    if (is<Compare>(operation)) return operation.result;
    return is<Not>(operation) ? operation.result : operation.result;
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Arithmetic | Unary | Compare | Not | Convert): ExpressionId {
    if (is<Compare>(operation)) return compared(frame, source, operation);
    if (is<Not>(operation)) {
        const value = operand(frame, source, operation.operand);
        return negated(frame.link.tree, value);
    }
    if (is<Arithmetic>(operation)) {
        const left = operand(frame, source, operation.left);
        const right = operand(frame, source, operation.right);
        const place = placeOf(frame, source, id, operation.fails);
        return arithmetic(frame.link, new NumericOperation(operation.operator, operation.domain, operation.policy), left, right, place);
    }
    if (is<Convert>(operation)) {
        const value = operand(frame, source, operation.operand);
        const place = placeOf(frame, source, id, operation.fails);
        return convert(frame.link, operation, value, place);
    }
    const value = operand(frame, source, operation.operand);
    const place = placeOf(frame, source, id, operation.fails);
    return single(frame.link, new NumericOperation(operation.operator, operation.domain, operation.policy), value, place);
}
