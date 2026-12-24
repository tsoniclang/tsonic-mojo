// Structure only: `brokenRule` finds nothing, and `emit/module` does not ask it yet.
// Owns: the rules G1 to G7 for loans in a finished body. A broken rule is a defect of this backend and never the fault of the program.
// Not here: whether a loan is allowed (the shared compiler), how it is made (`emit/transfer`).
// Design: LLD 03 section 5, which has the seven rules. tsonic-js has no such file: JavaScript does not check overlaps.
// Steps: 1. one function for each rule over the statements of the tree; 2. `emit/module` calls it for each routine and throws an `Error` with the
// text; 3. a test in test/output for each rule with a tree that breaks it.
// Proved by: test/output, and the programs of LLD 03 section 11 with `-O0`, `-O3` and the address checker.
import type { Block } from "../tree/block.js";
import type { Tree } from "../tree/tree.js";

// The text of the first rule that is broken, or null.
export function brokenRule(tree: Tree, body: Block): string | null { return null; }
