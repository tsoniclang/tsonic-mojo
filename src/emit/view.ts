// Structure only: both functions are stubs.
// Owns: making an interface value or a loan of one, and calls through its table.
// Not here: the form of a table (`layout/view`), its struct (`emit/struct`), the two pointers (`runtime/view`).
// Design: LLD 04 section 7. Follow src/emit/view.ts of tsonic-js. Different in Mojo: Mojo has no values of a trait, so a view is a pointer to
// the object and a pointer to a table of functions, which is a constant of the module of the interface.
// Steps: 1. the struct of a table in `emit/struct`; 2. the constant with the table of each delivery and its functions `(object, loop, ...)`; 3.
// `view`: `ViewLoan(objectof(lend(x)), table)` for a loan, `View(makeblock(x^), table)` for an owner; 4. `viewCall`.
// Proved by: interfaces/*, generics/interfaces*.
import type { InterfaceBuild } from "@core/build";
import type { Call } from "@core/call";
import type { OperationId } from "@core/operation";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// ViewLoan(objectof(lend(x)), lend(Table_Class)), or View(...) with the object in a block of its own.
export function view(frame: mut<Frame>, source: Source, variables: Variables, operation: InterfaceBuild): void {
    frame.link.refuse("view.view");
}

// x.table[].call_2(x.object, loop, a)
export function viewCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    frame.link.refuse("view.viewCall");
}
