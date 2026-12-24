import { AbsentConstant, AggregateConstant, CallableConstant, type ConstantId, FilledConstant, PatternConstant, ScalarConstant, TextConstant } from "@core/constant";
import { domainFloat32, NumericDomain } from "@names/standard";
import { floating, kindBoolean } from "@types/domains";
import type { Program } from "@program/program";
import type { Scalar } from "@types/value";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { runtimeInfinity32, runtimeInfinity64, runtimeNan32, runtimeNan64 } from "../runtime/catalog.js";
import { absent, FloatLiteral, IntegerLiteral } from "../tree/literal.js";
import { operatorNegate } from "../tree/operator.js";
import { type ExpressionId, reference, text, truth, unary } from "./expression.js";
import type { Link } from "./link.js";
import { signed } from "./number.js";

const singleInfinity: uint32 = 0x7f80_0000;
const doubleInfinity: uint32 = 0x7ff0_0000;
const signBit: uint32 = 0x8000_0000;

// NaN and the infinities have no literal.
function special(link: mut<Link>, single: boolean, high: uint32, low: uint32): ExpressionId | null {
    const word = single ? low : high;
    const size = word & 0x7fff_ffff;
    const infinity = single ? singleInfinity : doubleInfinity;
    if (size < infinity) return null;
    const endless = size === infinity && (single || low === 0);
    let name = single ? runtimeNan32 : runtimeNan64;
    if (endless) name = single ? runtimeInfinity32 : runtimeInfinity64;
    const binding = link.runtime(name);
    const value = reference(link.tree, binding);
    return endless && word >= signBit ? unary(link.tree, operatorNegate, value) : value;
}

function number(link: mut<Link>, domain: NumericDomain, high: uint32, low: uint32): ExpressionId {
    if (!floating(domain)) return link.tree.expressions.add(new IntegerLiteral(high, low, signed(domain)));
    const single = domain.same(domainFloat32);
    const other = special(link, single, high, low);
    return other === null ? link.tree.expressions.add(new FloatLiteral(high, low, single)) : other;
}

function scalar(link: mut<Link>, value: Scalar): ExpressionId {
    const subject = value.kind.subject;
    if (is<NumericDomain>(subject)) return number(link, subject, value.bits.high, value.bits.low);
    if (value.kind.same(kindBoolean)) return truth(link.tree, value.bits.low !== 0);
    // An index.
    return link.tree.expressions.add(new IntegerLiteral(0, value.bits.low, false));
}

// A constant where it is used.
export function constantValue(link: mut<Link>, program: Program, id: ConstantId): ExpressionId {
    const constant = program.rows.constants.at(id);
    if (is<ScalarConstant>(constant)) return scalar(link, constant.value);
    if (is<TextConstant>(constant)) return text(link.tree, constant.value);
    if (is<AbsentConstant>(constant)) return link.tree.expressions.add(absent);
    if (is<AggregateConstant | FilledConstant>(constant)) return link.refuse("a constant of an array, a list or an object");
    if (is<CallableConstant>(constant)) return link.refuse("a function as a constant");
    if (is<PatternConstant>(constant)) return link.refuse("a pattern");
    throw new Error("A body of an instance has a constant of a template");
}
