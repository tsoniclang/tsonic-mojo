import { is, type uint32 } from "@platform/core";
import { Binary, Choice, type Expression, Invoke, type ListLiteral, Load, Member, Named, type Receiver, type Reference, type Specialize, Take,
    type TypeValue, Unary } from "../tree/expression.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import { type AbsentLiteral, FloatLiteral, IntegerLiteral, type TextLiteral, type TruthLiteral } from "../tree/literal.js";
import { accessStrength, choiceStrength, primaryStrength, relationStrength } from "../tree/precedence.js";
import { floatStrength, integerStrength } from "./numbers.js";

export function strength(row: Expression): uint32 {
    if (is<Binary>(row)) return row.operator.strength;
    if (is<Unary>(row)) return row.operator.strength;
    if (is<Invoke>(row)) return accessStrength;
    if (is<Take | Member | Load>(row)) return accessStrength;
    if (is<Named>(row)) return choiceStrength;
    if (is<IntegerLiteral>(row)) return integerStrength(row);
    if (is<FloatLiteral>(row)) return floatStrength(row);
    if (is<Choice>(row)) return choiceStrength;
    return whole(row);
}

function whole(_row: Reference | Receiver | Specialize | TypeValue | Intrinsic | TextLiteral | TruthLiteral | AbsentLiteral | ListLiteral): uint32 { return primaryStrength; }

// `a < b < c` compares twice in Mojo, so a comparison inside another one always has parentheses.
export function leftStrength(parent: Binary): uint32 {
    return parent.operator.strength === relationStrength ? relationStrength + 1 : parent.operator.strength;
}

export function rightStrength(parent: Binary): uint32 { return parent.operator.strength + 1; }
