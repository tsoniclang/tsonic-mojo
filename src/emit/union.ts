// Structure only: `test` knows only absence, and `widen` is a stub.
// Owns: tests of an arm, a value of one arm or of a narrower union in a wider one.
// Not here: which form a union has (`layout/union`), the arm as a place (`emit/place`), the struct of a union (`emit/struct`).
// Design: LLD 02 section 4, LLD 03 section 4. Follow src/emit/union.ts of tsonic-js. Different in Mojo: a union with one arm and absence is
// `Optional`, every other one a struct with a tag. The tag of an arm is the same in every union (`armTag`), so a wider union keeps it.
// Steps: 1. `test` with the tag: `x.tag == n`, joined by `or` for several arms, for a loan `loan.tag`; 2. `widen` of one arm:
// `Union_n(Which[tag](), value^)`; 3. of a union: move the words; 4. loans: `armloan`, `armnumber`, `widearm`.
// Proved by: unions/*, code/rounds, constants/instances.
import type { Widen } from "@core/build";
import type { Test } from "@core/compute";
import type { mut } from "@platform/core";
import { absence, onlyArm } from "../layout/union.js";
import { absent } from "../tree/literal.js";
import { operatorIs, operatorIsNot } from "../tree/operator.js";
import { binary, type ExpressionId } from "./expression.js";
import { type Frame, Result } from "./frame.js";
import { give } from "./operand.js";
import { placeSpot } from "./place.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// x is not None, or x is None if absence is the arm. Null for a union with a tag.
function presence(frame: mut<Frame>, source: Source, operation: Test): ExpressionId | null {
    const type = source.place(operation.place).type;
    if (onlyArm(source.program, type) === null || operation.arms.count !== 1) return null;
    const spot = placeSpot(frame, source, operation.place);
    const arm = source.code.body.rows.pool.at(operation.arms, 0);
    const none = frame.link.tree.expressions.add(absent);
    const operator = absence(source.program, arm) ? operatorIs : operatorIsNot;
    return binary(frame.link.tree, operator, spot.value, none);
}

export function test(frame: mut<Frame>, source: Source, variables: Variables, operation: Test): void {
    const value = presence(frame, source, operation) ?? frame.link.refuse("union.test");
    give(frame, source, variables, operation.result, new Result(value, false));
}

export function widen(frame: mut<Frame>, source: Source, variables: Variables, operation: Widen): void {
    frame.link.refuse("union.widen");
}
