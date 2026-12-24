// Structure only: everything except the text of an error and `lock` is a stub.
// Owns: the calls for `Shared`, `Weak`, `Atomic`, `Mutex` and the text of an error.
// Not here: how they count (`runtime/shared`, `runtime/mutex`), the value inside as a place (`emit/place`, `payload`), their releases
// (`emit/release`), making an error (`emit/call`).
// Design: LLD 02 section 9, LLD 05 section 10. Follow src/emit/shared.ts and src/emit/lock.ts of tsonic-js, which are one file here. Different
// in Mojo: the counts are plain if `layout/thread` says that no other thread has an owner.
// Steps: 1. the functions of `runtime/shared`, with `Shared` and `Weak` as `Copyable`, so that `emit/transfer` can copy them; 2. `share`,
// `weaken`, `upgrade`; 3. `runtime/mutex`, `mutex`; 4. `atomic`, `load`, `store`.
// Proved by: ownership/shared*, concurrency/*, test/programs with the thread checker.
import { BuiltInTarget, type Call } from "@core/call";
import type { OperationId } from "@core/operation";
import { Error, is, type mut } from "@platform/core";
import { builtAtomic, builtErrorText, type BuiltIn, builtLoad, builtLock, builtMutex, builtShared, builtStore, builtUpgrade, builtWeaken }
    from "@types/operations";
import { runtimeLockmutex, type RuntimeName } from "../runtime/catalog.js";
import { type ExpressionId, member } from "./expression.js";
import type { Frame } from "./frame.js";
import { finish, input, plainCall } from "./operand.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// failure.text
function errorText(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const error = input(frame, source, operation, 0);
    return member(frame.link.tree, error, "text");
}

// `Shared[P, atomic](value)`; `atomic` is `layout.threads.atomic(payload)`.
function share(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("shared.share");
}

// `Atomic[D](value)` of Mojo in a block that owners share; a truth value is a `UInt8`.
function atomic(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("shared.atomic");
}

// `Mutex[P](value)`.
function mutex(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("shared.mutex");
}

// `x.load()`.
function load(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("shared.load");
}

// `x.store(value)`.
function store(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("shared.store");
}

// `weakof(x)`.
function weaken(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("shared.weaken");
}

// `upgradeweak(x)`, an `Optional`.
function upgrade(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("shared.upgrade");
}

// The operations that are one call of the runtime with the same inputs. The second function says which of them can fail.
function runtimeOf(operation: BuiltIn): RuntimeName | null {
    return operation.same(builtLock) ? runtimeLockmutex : null;
}

function placed(operation: BuiltIn): boolean {
    return operation.same(builtLock);
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    const name = runtimeOf(built);
    if (name !== null) return plainCall(frame, source, id, operation, name, placed(built));
    if (built.same(builtErrorText)) return errorText(frame, source, operation);
    if (built.same(builtShared)) return share(frame, source, id, operation);
    if (built.same(builtAtomic)) return atomic(frame, source, id, operation);
    if (built.same(builtMutex)) return mutex(frame, source, id, operation);
    if (built.same(builtLoad)) return load(frame, source, id, operation);
    if (built.same(builtStore)) return store(frame, source, id, operation);
    if (built.same(builtWeaken)) return weaken(frame, source, id, operation);
    if (built.same(builtUpgrade)) return upgrade(frame, source, id, operation);
    throw new Error("An operation that does not belong here");
}

// An operation of a resource of the language.
export function resourceCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of the language");
    const value = valueOf(frame, source, id, operation, target.operation);
    finish(frame, source, variables, id, operation, value);
}
