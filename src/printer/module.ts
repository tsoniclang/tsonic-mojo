import { appendText, createText, finishText } from "@platform/unicode";
import { is, type mut, type uint32 } from "@platform/core";
import { FunctionItem, Import, type Item } from "../tree/item.js";
import { choiceStrength } from "../tree/precedence.js";
import type { Tree } from "../tree/tree.js";
import { Code } from "./code.js";
import { identifier } from "./words.js";
import { Writer } from "./writer.js";

function link(out: mut<Writer>, module: string, name: string, own: string): void {
    out.text("from ");
    out.text(module);
    out.text(" import ");
    identifier(out, name);
    if (name !== own) {
        out.text(" as ");
        identifier(out, own);
    }
    out.text("\n");
}

function printItem(code: mut<Code>, item: Item): void {
    if (is<Import>(item)) return link(code.out, item.module, item.name, code.names.of(item.binding));
    if (is<FunctionItem>(item)) {
        code.out.text("\n\ndef ");
        code.name(item.binding);
        code.routine(item.routine);
    } else {
        code.out.text("comptime ");
        code.name(item.binding);
        code.out.text(": ");
        code.type(item.type);
        code.out.text(" = ");
        code.expression(item.value, choiceStrength);
    }
    code.out.text("\n");
}

// The names of Mojo that the module hides are imported under another name. Only the finished text says which ones it needs.
function hidden(code: Code): string {
    let out = new Writer();
    for (let position: uint32 = 0; position < code.names.hiddenCount(); position += 1) {
        const alias = code.names.hiddenAlias(position);
        if (alias !== null) link(out, "std.prelude", code.names.hiddenName(position), alias);
    }
    return out.finish();
}

// The name that an item gives to the whole module.
function declare(code: mut<Code>, item: Item): void {
    if (is<Import>(item)) code.declare(item.binding);
    else if (is<FunctionItem>(item)) code.declare(item.binding);
    else code.declare(item.binding);
}

export function printModule(tree: Tree): string {
    let code = new Code(tree);
    const count = tree.items.count();
    for (let position: uint32 = 0; position < count; position += 1) declare(code, tree.items.row(position));
    for (let position: uint32 = 0; position < count; position += 1) printItem(code, tree.items.row(position));
    let text = createText();
    appendText(text, hidden(code));
    appendText(text, code.out.finish());
    return finishText(text);
}
