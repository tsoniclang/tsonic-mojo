import { appendRow, createList, type List } from "@platform/list";
import { move } from "@platform/core";

export const buildFlag = "TSONIC_BUILD";

// What `mojo build` has to get beside the folder of the output. Without `contract=off` a product and a sum are rounded once
// together, which gives another result than on the other targets.
export function buildOptions(): List<string> {
    let options = createList<string>();
    appendRow(options, "--fp-mode");
    appendRow(options, "contract=off");
    appendRow(options, "-D");
    appendRow(options, buildFlag);
    return move(options);
}
