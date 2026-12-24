// Structure only: `resume` is a stub, and nothing calls it before `emit/suspend` writes `step`.
// Owns: the code at the top of `step` that leads back to a point of suspension.
// Not here: the frame (`emit/suspend`).
// Design: LLD 05 section 2, "The way back". tsonic-js has no such file: its generators do this.
// Steps: 1. the path of blocks from the root to the operation, from `Outline`; 2. each `if` on the path takes the side with the point, each
// loop begins in its middle, each `try` is entered again; 3. what comes before the point is skipped by a variable `resuming`.
// Proved by: concurrency/*, loops/sequences*: a wait inside of a branch, a loop, a `try`, a `finally`.
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";

// The statements that go to the block with this point.
export function resume(frame: mut<Frame>, source: Source, point: OperationId): void {
    frame.link.refuse("resume.resume");
}
