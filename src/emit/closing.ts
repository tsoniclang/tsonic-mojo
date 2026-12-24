// Structure only: `closeAt` is a stub, and nothing calls it before `emit/suspend` writes `close`.
// Owns: what `close` of a frame does at each of its states.
// Not here: when somebody closes (`Program`), the text of a release (`emit/release`).
// Design: LLD 05 section 6. Follow src/emit/closing.ts of tsonic-js for which finalizers run; there the generator runs them, here `close` has one
// branch for each state.
// Steps: 1. the releases of the exits with the way `closed` of the operation, from the inner scope to the outer one; 2. the finalizers around
// the point, as in `Closing` of tsonic-js; 3. an error in a release: the others run, the last error leaves; 4. a chain of frames.
// Proved by: concurrency/close*, failure/open-releases, failure/released-handlers.
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";

// The branch of `close` for a body that waits at this operation.
export function closeAt(frame: mut<Frame>, source: Source, point: OperationId): void {
    frame.link.refuse("closing.closeAt");
}
