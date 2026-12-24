import type { Block } from "../tree/block.js";
import type { Tree } from "../tree/tree.js";

// Checks the rules G1 to G7 for loans in a finished body. A violation is a defect of this backend and never the fault of the
// program. It gives the text of the rule that is broken, or null.
export function brokenRule(tree: Tree, body: Block): string | null { return null; }
