import { appendText, createText, finishText } from "@platform/unicode";
import { findUnits, sliceUnits, unitLength } from "@platform/strings";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { ConstantItem, FunctionItem, Import, StructItem, type Item } from "../tree/item.js";
import { choiceStrength } from "../tree/precedence.js";
import type { Tree } from "../tree/tree.js";
import { Code } from "./code.js";
import { identifier } from "./words.js";
import { Writer } from "./writer.js";

// The parts between the points can be any names.
function path(out: mut<Writer>, module: string): void {
    let start: uint32 = 0;
    while (true) {
        const end = findUnits(module, ".", start);
        const part = sliceUnits(module, start, end === null ? unitLength(module) : end);
        if (part === null) throw new Error("Split a character of the output");
        identifier(out, part);
        if (end === null) return;
        out.text(".");
        start = end + 1;
    }
}

function link(out: mut<Writer>, module: string, name: string, own: string): void {
    out.text("from ");
    path(out, module);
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
    if (is<StructItem>(item)) {
        code.out.text("\n\n");
        code.structure(item);
    } else if (is<FunctionItem>(item)) {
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

// The names of the module itself come first, because other modules use them. Then nothing of the module changes them.
function declare(code: mut<Code>, tree: Tree): void {
    const count = tree.items.count();
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        if (is<FunctionItem>(item)) code.declare(item.binding);
        else if (is<ConstantItem>(item)) code.declare(item.binding);
        else if (is<StructItem>(item)) code.declare(item.binding);
    }
    code.names.reserve(tree.bindings);
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        if (is<Import>(item)) code.declare(item.binding);
    }
}

export function printModule(tree: Tree): string {
    let code = new Code(tree);
    declare(code, tree);
    const count = tree.items.count();
    let linked = false;
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        // An empty line ends the imports.
        if (linked && is<ConstantItem>(item)) code.out.text("\n");
        linked = is<Import>(item);
        printItem(code, item);
    }
    let text = createText();
    appendText(text, hidden(code));
    appendText(text, code.out.finish());
    return finishText(text);
}
