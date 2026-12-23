import { is, type uint32 } from "@platform/core";
import { Binary, Choice, Invoke, Take, Unary, type Expression, type Reference, type Specialize } from "../tree/expression.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import { FloatLiteral, IntegerLiteral, type TextLiteral, type TruthLiteral } from "../tree/literal.js";
import { accessStrength, choiceStrength, primaryStrength, relationStrength } from "../tree/precedence.js";
import { floatStrength, integerStrength } from "./numbers.js";

export function strength(row: Expression): uint32 {
    if (is<Binary>(row)) return row.operator.strength;
    if (is<Unary>(row)) return row.operator.strength;
    if (is<Invoke>(row)) return accessStrength;
    if (is<Take>(row)) return accessStrength;
    if (is<IntegerLiteral>(row)) return integerStrength(row);
    if (is<FloatLiteral>(row)) return floatStrength(row);
    if (is<Choice>(row)) return choiceStrength;
    return whole(row);
}

function whole(_row: Reference | Specialize | Intrinsic | TextLiteral | TruthLiteral): uint32 { return primaryStrength; }

// `a < b < c` compares twice in Mojo, so a comparison inside another one always has parentheses.
export function leftStrength(parent: Binary): uint32 {
    return parent.operator.strength === relationStrength ? relationStrength + 1 : parent.operator.strength;
}

export function rightStrength(parent: Binary): uint32 { return parent.operator.strength + 1; }
