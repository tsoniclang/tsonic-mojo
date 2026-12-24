// Structure only: `rewrite` is a stub, and no function of `runtime/pattern` has a body, so every call is refused by its name.
// Owns: the calls for `RegExp` and `Match`.
// Not here: the engine (`runtime/pattern`, `pattern_steps`, `pattern_search`), a pattern in the source (`emit/constant`).
// Design: LLD 04 section 13. Follow src/emit/pattern.ts of tsonic-js. Different in Mojo: Mojo has no regular expressions, so the engine is
// ours; an input that is left out (`match` without a position) needs `searchpattern` instead of `searchfrom`.
// Steps: 1. the engine; 2. the inputs that can be left out; 3. `rewrite` after function values work.
// Proved by: patterns/*, text/patterns*.
import { BuiltInTarget, type Call } from "@core/call";
import type { OperationId } from "@core/operation";
import { Error, is, type mut } from "@platform/core";
import { builtDivide, builtGroup, builtGroupEnd, builtGroupStart, type BuiltIn, builtMatch, builtMatchEnd, builtMatches, builtMatchStart,
    builtMatchText, builtNamed, builtNamedEnd, builtNamedStart, builtRegExp, builtRewrite, builtRewriteAll, builtSwap, builtSwapAll,
    builtTest } from "@types/operations";
import { runtimeBuildpattern, runtimeDividetext, runtimeGroupend, runtimeGroupstart, runtimeGrouptext, runtimeMatchend, runtimeMatches,
    runtimeMatchstart, runtimeMatchtext, type RuntimeName, runtimeNamedend, runtimeNamedstart, runtimeNamedtext, runtimeSearchfrom,
    runtimeSwapevery, runtimeSwapfirst, runtimeTestpattern } from "../runtime/catalog.js";
import type { ExpressionId } from "./expression.js";
import type { Frame } from "./frame.js";
import { finish, plainCall } from "./operand.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// The replacement with a function: a loop over `searchfrom` that calls it.
function rewrite(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("pattern.rewrite");
}

// The operations that are one call of the runtime with the same inputs. The second function says which of them can fail.
function runtimeOf(operation: BuiltIn): RuntimeName | null {
    if (operation.same(builtRegExp)) return runtimeBuildpattern;
    if (operation.same(builtTest)) return runtimeTestpattern;
    if (operation.same(builtMatch)) return runtimeSearchfrom;
    if (operation.same(builtMatches)) return runtimeMatches;
    if (operation.same(builtSwap)) return runtimeSwapfirst;
    if (operation.same(builtSwapAll)) return runtimeSwapevery;
    if (operation.same(builtDivide)) return runtimeDividetext;
    if (operation.same(builtMatchText)) return runtimeMatchtext;
    if (operation.same(builtMatchStart)) return runtimeMatchstart;
    if (operation.same(builtMatchEnd)) return runtimeMatchend;
    if (operation.same(builtGroup)) return runtimeGrouptext;
    if (operation.same(builtGroupStart)) return runtimeGroupstart;
    if (operation.same(builtGroupEnd)) return runtimeGroupend;
    if (operation.same(builtNamed)) return runtimeNamedtext;
    if (operation.same(builtNamedStart)) return runtimeNamedstart;
    return operation.same(builtNamedEnd) ? runtimeNamedend : null;
}

function placed(operation: BuiltIn): boolean {
    return operation.same(builtRegExp) || operation.same(builtMatch) || operation.same(builtGroup) || operation.same(builtGroupStart) || operation.same(builtGroupEnd) || operation.same(builtNamed) || operation.same(builtNamedStart) || operation.same(builtNamedEnd);
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    const name = runtimeOf(built);
    if (name !== null) return plainCall(frame, source, id, operation, name, placed(built));
    if (built.same(builtRewrite) || built.same(builtRewriteAll)) return rewrite(frame, source, id, operation);
    throw new Error("An operation that does not belong here");
}

// An operation of a pattern or a match.
export function patternCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of the language");
    const value = valueOf(frame, source, id, operation, target.operation);
    finish(frame, source, variables, id, operation, value);
}
