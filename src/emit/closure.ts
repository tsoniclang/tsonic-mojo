// Structure only: both functions are stubs.
// Owns: environments, function values and calls through them.
// Not here: whether an environment needs a block (`layout/environment`), the captures (`Capture` of the shared compiler), releases
// (`emit/release`).
// Design: LLD 04 section 6. Follow src/emit/closure.ts of tsonic-js. Different in Mojo: a function value is `Function(object, code)`. The
// environment is a struct `Environment_n` that begins with `Head`; each capture is a field, and in the body of the closure the slot of a
// capture stands for `known[Environment_n](object)[].field` (`frame.settle`).
// Steps: 1. the struct of an environment and the function of a closure `closure_n(object, loop, a, b)` in `emit/module`; 2. `closure` for a
// closure that does not leave its frame; 3. an environment in a block with its release in `Head.give`; 4. `valueCall`; 5. a function of the
// program as a value (`emit/constant`).
// Proved by: closures/*, functions/values*, classes/class-constants:arrow.
import type { ClosureBuild } from "@core/build";
import type { Call } from "@core/call";
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// var env = Environment_3(Head(None), a, lend(b)); Function(lendstate(env.head), closure_3)
export function closure(frame: mut<Frame>, source: Source, variables: Variables, operation: ClosureBuild): void {
    frame.link.refuse("closure.closure");
}

// f.code(f.object, loop, a, b). The loop is a hidden input of every function value.
export function valueCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    frame.link.refuse("closure.valueCall");
}
