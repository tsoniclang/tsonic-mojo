// Structure only: everything that is not one call of the runtime is a stub.
// Owns: the calls for operations of maps and sets, and the search `Find`.
// Not here: how the map works (`runtime/map`), the places `keyat` and `valueat` (`emit/place`), `count` (`emit/list`).
// Design: LLD 02 section 8, LLD 03 section 4. Follow src/emit/map.ts of tsonic-js. Different in Mojo: an entry is an `Int32`, less than
// zero if there is none; the map of Mojo's library is not used, because it copies values.
// Steps: 1. `make`, `has`, `put`; 2. `find`; 3. `look`, `found`; 4. `replace` with a planned release of the value.
// Proved by: maps/*, loops/maps*, generics/containers.
import { BuiltInTarget, type Call } from "@core/call";
import type { Find } from "@core/compute";
import type { OperationId } from "@core/operation";
import { Error, is, type mut } from "@platform/core";
import { builtExclude, builtFirst, builtFollowing, builtFound, builtGet, builtHas, type BuiltIn, builtInclude, builtLook, builtMap,
    builtPut, builtReplace, builtSet, builtTake } from "@types/operations";
import { runtimeExcludekey, runtimeGetcopy, runtimeIncludekey, type RuntimeName } from "../runtime/catalog.js";
import { type ExpressionId, method0, method1 } from "./expression.js";
import type { Frame } from "./frame.js";
import { finish, input, plainCall } from "./operand.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// m.take(k), m.first(), m.following(entry)
function onMap(frame: mut<Frame>, source: Source, operation: Call, name: string): ExpressionId {
    const map = input(frame, source, operation, 0);
    if (operation.inputs.count === 1) return method0(frame.link.tree, map, name);
    const other = input(frame, source, operation, 1);
    return method1(frame.link.tree, map, name, other);
}

// `OrderedMap[K, V]()`, for a set with `Present` as V.
function make(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("map.make");
}

// `m.find(k) >= 0`.
function has(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("map.has");
}

// `putentry(m, k, v)`, or `putplanned` if `planned(link, value)`.
function put(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("map.put");
}

// `m.replace(k, v)`: the old value as an `Optional`.
function replace(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("map.replace");
}

// A loan that can be missing: `lendmaybe`, LLD 03 section 4. `Find` with `misses` gives the entry.
function look(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("map.look");
}

// Whether `Find` or the step of a loop has an entry: `entry >= 0`.
function found(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("map.found");
}

// The operations that are one call of the runtime with the same inputs. The second function says which of them can fail.
function runtimeOf(operation: BuiltIn): RuntimeName | null {
    if (operation.same(builtGet)) return runtimeGetcopy;
    if (operation.same(builtInclude)) return runtimeIncludekey;
    return operation.same(builtExclude) ? runtimeExcludekey : null;
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    const name = runtimeOf(built);
    if (name !== null) return plainCall(frame, source, id, operation, name, false);
    if (built.same(builtTake)) return onMap(frame, source, operation, "take");
    if (built.same(builtFirst)) return onMap(frame, source, operation, "first");
    if (built.same(builtFollowing)) return onMap(frame, source, operation, "following");
    if (built.same(builtMap) || built.same(builtSet)) return make(frame, source, id, operation);
    if (built.same(builtHas)) return has(frame, source, id, operation);
    if (built.same(builtPut)) return put(frame, source, id, operation);
    if (built.same(builtReplace)) return replace(frame, source, id, operation);
    if (built.same(builtLook)) return look(frame, source, id, operation);
    if (built.same(builtFound)) return found(frame, source, id, operation);
    throw new Error("An operation that does not belong here");
}

// An operation of a map or a set.
export function mapCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of the language");
    const value = valueOf(frame, source, id, operation, target.operation);
    finish(frame, source, variables, id, operation, value);
}

// m.find(k), and needentry(m.find(k), place) if a missing key is a failure.
export function find(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Find): void {
    frame.link.refuse("map.find");
}
