// Structure only: everything except `count` is a stub.
// Owns: the calls for operations of arrays, lists and slices, and the check of an index.
// Not here: how they work (`runtime/list`, `runtime/slice`), taking a list apart (`emit/parts`), `count` of a map (it comes here too).
// Design: LLD 02 section 6, LLD 04 sections 9 and 11. Follow src/emit/list.ts of tsonic-js. Different in Mojo: a list has one owner and
// no copies by itself, a slice is a `Span`, an index is `UInt32` and goes to `unsafe_get(Int(i))` after its check.
// Steps: 1. `bound`; 2. `add`, `pop`, `clear`, `reserve`; 3. `part` with `partSource`; 4. `remove`, `exchange`, `resize`.
// Proved by: lists/*, slices/*, loops/*, arrays/index-*.
import { BuiltInTarget, type Call } from "@core/call";
import type { Bound } from "@core/compute";
import type { OperationId } from "@core/operation";
import { Error, is, type mut } from "@platform/core";
import { kindMap, kindSet } from "@types/domains";
import { builtAdd, builtClear, builtCount, builtExchange, builtHalves, builtHalvesToChange, type BuiltIn, builtPart, builtPartToChange,
    builtPop, builtRemove, builtReserve, builtResize } from "@types/operations";
import { intrinsicLen, intrinsicUInt32 } from "../tree/intrinsic.js";
import { type ExpressionId, invoke1, method0 } from "./expression.js";
import type { Frame } from "./frame.js";
import { finish, input, inputType } from "./operand.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// UInt32(len(xs)), or m.count() for a map.
function count(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    const value = input(frame, source, operation, 0);
    const kind = source.program.types.kind(type);
    if (kind.same(kindMap) || kind.same(kindSet)) return method0(frame.link.tree, value, "count");
    const callee = frame.link.tree.expressions.add(intrinsicLen);
    const length = invoke1(frame.link.tree, callee, value);
    const number = frame.link.tree.expressions.add(intrinsicUInt32);
    return invoke1(frame.link.tree, number, length);
}

// `xs.append(x)`. The result is the new count, if something reads it.
function add(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.add");
}

// `poplast(xs)`, an `Optional`.
function pop(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.pop");
}

// `removeat(xs, i, place)`.
function remove(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.remove");
}

// `exchangeat(partfrom(xs, 0, place), i, j, place)`.
function exchange(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.exchange");
}

// `xs.clear()`, or `clearplanned(xs)` if `planned(link, element)`.
function clear(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.clear");
}

// `xs.reserve(Int(n))`.
function reserve(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.reserve");
}

// `resizelist(xs, n, value)`, or `resizeplanned` if `planned(link, element)`.
function resize(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.resize");
}

// `partof(view, start, end, place)`, or `partfrom(view, start, place)` with one bound. `view` is `Span(xs)`, or the slice itself.
function part(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.part");
}

// Belongs to `Split` in `emit/parts`, which checks once and makes both parts.
function halves(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("list.halves");
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    if (built.same(builtCount)) return count(frame, source, operation);
    if (built.same(builtAdd)) return add(frame, source, id, operation);
    if (built.same(builtPop)) return pop(frame, source, id, operation);
    if (built.same(builtRemove)) return remove(frame, source, id, operation);
    if (built.same(builtExchange)) return exchange(frame, source, id, operation);
    if (built.same(builtClear)) return clear(frame, source, id, operation);
    if (built.same(builtReserve)) return reserve(frame, source, id, operation);
    if (built.same(builtResize)) return resize(frame, source, id, operation);
    if (built.same(builtPart) || built.same(builtPartToChange)) return part(frame, source, id, operation);
    if (built.same(builtHalves) || built.same(builtHalvesToChange)) return halves(frame, source, id, operation);
    throw new Error("An operation that does not belong here");
}

// An operation of an array, a list or a slice.
export function listCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of the language");
    const value = valueOf(frame, source, id, operation, target.operation);
    finish(frame, source, variables, id, operation, value);
}

// if i >= UInt32(len(xs)): raise bounds(place). It is a statement before the place is used, and gives the index as its result.
export function bound(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Bound): void {
    frame.link.refuse("list.bound");
}
