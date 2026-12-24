import type { Widen } from "@core/build";
import type { Test } from "@core/compute";
import { is, type mut, type uint32 } from "@platform/core";
import type { Id } from "@base/id";
import type { TypeId } from "@types/type-rows";
import { type LoanForm, loanForm, loanMaybe, loanUnion, loanValue, loanWide } from "../layout/loan.js";
import { absence, armTag, onlyArm, tagged } from "../layout/union.js";
import { runtimeArmloan, runtimeArmof, runtimeBox, runtimeLoanmaybe, runtimeMaybearm, runtimeMaybeloan, runtimeMaybewide, runtimeNarrowloan,
    runtimeNoarm, runtimeOptionalof, runtimeWidearm, runtimeWidemaybe } from "../runtime/catalog.js";
import { absent } from "../tree/literal.js";
import { operatorEqual, operatorIs, operatorIsNot, operatorOr } from "../tree/operator.js";
import { intrinsicUInt32 } from "../tree/intrinsic.js";
import type { Type } from "../tree/type.js";
import { binary, type ExpressionId, integer, invoke0, invoke1, invoke2, member, method0, reference, typeValue } from "./expression.js";
import { type Frame, literal, Result } from "./frame.js";
import type { Link } from "./link.js";
import { give, stored } from "./operand.js";
import { applied, applied2, placeSpot, runtimeCall } from "./place.js";
import type { Source } from "./source.js";
import { armType, loanType, valueType } from "./typing.js";
import type { Variables } from "./variable.js";

// x is not None, or x is None if absence is the arm.
function presence(link: mut<Link>, union: ExpressionId, arm: TypeId): ExpressionId {
    const none = link.tree.expressions.add(absent);
    return binary(link.tree, absence(link.program, arm) ? operatorIs : operatorIsNot, union, none);
}

export function test(frame: mut<Frame>, source: Source, variables: Variables, operation: Test): void {
    const spot = placeSpot(frame, source, operation.place);
    if (onlyArm(source.program, spot.type) !== null) {
        const arm = source.code.body.rows.pool.at(operation.arms, 0);
        const value = operation.arms.count === 1 ? presence(frame.link, spot.value, arm) : frame.link.refuse("a test for every arm");
        return give(frame, source, variables, operation.result, new Result(value, false));
    }
    let tag = member(frame.link.tree, spot.value, "tag");
    if (operation.arms.count > 1) {
        const type = frame.link.plain(intrinsicUInt32);
        tag = frame.keep(tag, type);
    }
    let result: ExpressionId | null = null;
    for (let position: uint32 = 0; position < operation.arms.count; position += 1) {
        const arm = source.code.body.rows.pool.at(operation.arms, position);
        const number = integer(frame.link.tree, armTag(source.program, arm));
        const one = binary(frame.link.tree, operatorEqual, tag, number);
        result = result === null ? one : binary(frame.link.tree, operatorOr, result, one);
    }
    const value = result ?? frame.link.refuse("a test without an arm");
    give(frame, source, variables, operation.result, new Result(value, false));
}

// Union_1(parts)
function inUnion(link: mut<Link>, union: TypeId, parts: ExpressionId): ExpressionId {
    const type = valueType(link, union);
    const callee = typeValue(link.tree, type);
    return invoke1(link.tree, callee, parts);
}

function noArm(link: mut<Link>): ExpressionId {
    const binding = link.runtime(runtimeNoarm);
    const callee = reference(link.tree, binding);
    return invoke0(link.tree, callee);
}

function typedNumber(link: mut<Link>, arm: TypeId): ExpressionId { return integer(link.tree, armTag(link.program, arm)); }

// An owned value of one arm, or of another union, as a value of the union.
function widenValue(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    const narrow = onlyArm(link.program, to);
    if (absence(link.program, from)) {
        if (narrow !== null) return value;
        const none = noArm(link);
        return inUnion(link, to, none);
    }
    if (tagged(link.program, from)) {
        const parts = method0(link.tree, value, "open");
        if (narrow === null) return inUnion(link, to, parts);
        const type = armType(link, narrow);
        const tag = typedNumber(link, narrow);
        return applied2(link, runtimeOptionalof, type, parts, tag);
    }
    const only = onlyArm(link.program, from);
    if (only !== null) {
        if (narrow !== null) return value;
        const type = armType(link, only);
        const tag = typedNumber(link, only);
        const parts = applied2(link, runtimeMaybearm, type, value, tag);
        return inUnion(link, to, parts);
    }
    const type = armType(link, from);
    let inside = value;
    if (link.layout.boxes.has(from)) {
        const callee = typeValue(link.tree, type);
        inside = invoke1(link.tree, callee, value);
    }
    if (narrow !== null) {
        // Mojo makes one conversion from a literal and not two.
        if (!literal(link.tree, inside)) return inside;
        const union = valueType(link, to);
        const callee = typeValue(link.tree, union);
        return invoke1(link.tree, callee, inside);
    }
    const tag = typedNumber(link, from);
    const parts = applied2(link, runtimeArmof, type, inside, tag);
    return inUnion(link, to, parts);
}

// The form of the loan of a union that is wanted, from the loan of one arm or of another union.
function widenLoan(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    const wanted = loanForm(link.program, to, false);
    if (wanted.same(loanValue)) return widenValue(link, from, to, value);
    if (absence(link.program, from)) return wanted.same(loanMaybe) ? value : noLoan(link, to, wanted);
    const given = loanForm(link.program, from, false);
    if (tagged(link.program, from)) {
        // A union of numbers is stored, and its loan is a copy.
        const lent = given.same(loanValue) ? method0(link.tree, value, "lent") : value;
        const form = given.same(loanValue) ? loanUnion : given;
        return betweenLoans(link, form, to, wanted, lent);
    }
    const only = onlyArm(link.program, from);
    if (wanted.same(loanMaybe)) return value;
    const wide = wanted.same(loanWide);
    const arm = only ?? from;
    const type = loanType(link, arm, false);
    const tag = typedNumber(link, arm);
    if (only !== null) return applied2(link, wide ? runtimeMaybewide : runtimeMaybeloan, type, value, tag);
    return applied2(link, wide ? runtimeWidearm : runtimeArmloan, type, value, tag);
}

function betweenLoans(link: mut<Link>, given: LoanForm, to: TypeId, wanted: LoanForm, value: ExpressionId): ExpressionId {
    if (wanted.same(loanMaybe)) {
        const arm = onlyArm(link.program, to);
        if (arm === null) return link.refuse("a loan of this union");
        const type = loanType(link, arm, false);
        return applied(link, given.same(loanWide) ? runtimeWidemaybe : runtimeLoanmaybe, type, value);
    }
    if (given.same(wanted)) return value;
    if (given.same(loanWide)) return runtimeCall(link, runtimeNarrowloan, value);
    const type = loanType(link, to, false);
    const callee = typeValue(link.tree, type);
    return invoke1(link.tree, callee, value);
}

function noLoan(link: mut<Link>, to: TypeId, wanted: LoanForm): ExpressionId {
    const type = loanType(link, to, false);
    const callee = typeValue(link.tree, type);
    const zero = integer(link.tree, 0);
    return wanted.same(loanWide) ? invoke1(link.tree, callee, zero) : invoke2(link.tree, callee, zero, zero);
}

export function widen(frame: mut<Frame>, source: Source, variables: Variables, operation: Widen): void {
    const content = source.slot(operation.result).content;
    const given = stored(frame, source, operation.value, operation.from, content);
    const value = content.owned() ? widenValue(frame.link, operation.from, operation.to, given) : widenLoan(frame.link, operation.from, operation.to, given);
    give(frame, source, variables, operation.result, new Result(value, false));
}
