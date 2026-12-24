// Structure only: every operation is a stub.
// Owns: the struct `Frame_n` of a function that waits, its function `step`, a wait, an item, the step of a loop over a sequence.
// Not here: where a frame lies (`layout/suspended`), the way back into it (`emit/resume`), closing it (`emit/closing`).
// Design: LLD 05 sections 2, 4, 7 and 8. Follow src/emit/suspend.ts of tsonic-js only for the order of the steps. Different in Mojo: JavaScript
// has generators, Mojo has nothing usable, so a body that waits becomes a struct with a state number and every slot that lives across a wait
// is a field.
// Steps: 1. the fields of a frame from `Fact.live` and `Continuation`; 2. `step` with the state at the top (`emit/resume`); 3. `start` and
// `wait`; 4. `item` and `advance`; 5. async sequences; 6. `project/start` for an entry that waits.
// Proved by: concurrency/*, loops/sequences*, failure/open-releases, test/runtime/loop.mojo.
import { type Advance, Await, Start, Yield } from "@core/control";
import type { OperationId } from "@core/operation";
import { is, type mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// Frame_4(loop, a, b): the frame lies in the frame around it, or in a block with its table.
function start(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Start): void { frame.link.refuse("suspend.start"); }

// self.state = 3; if not self.task.step(loop): return False; then the result or its error
function wait(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Await): void { frame.link.refuse("suspend.wait"); }

// self.item = value; self.state = 4; return True
function item(frame: mut<Frame>, source: Source, id: OperationId, operation: Yield): void { frame.link.refuse("suspend.item"); }

// One step of a sequence in a loop: whether there is an item, and the item.
function advance(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Advance): void { frame.link.refuse("suspend.advance"); }

export function suspend(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Start | Await | Yield | Advance): void {
    if (is<Start>(operation)) return start(frame, source, variables, id, operation);
    if (is<Await>(operation)) return wait(frame, source, variables, id, operation);
    if (is<Yield>(operation)) return item(frame, source, id, operation);
    advance(frame, source, variables, id, operation);
}
