import type { mut, uint32 } from "@platform/core";
import type { StructForm } from "../tree/item.js";
import { originChange, type OriginName, originRead } from "../tree/type.js";
import type { TypePrinter } from "./types.js";

function parameter(text: mut<TypePrinter>, origin: OriginName): void {
    text.out.text(origin.name);
    text.out.text(": ");
    text.intrinsic(origin.bound);
}

// The head of a struct after its name: `[r: ImmOrigin](Movable, Copyable):`. A planned release has its error as the first line.
export function structHead(text: mut<TypePrinter>, form: StructForm): void {
    if (form.reads || form.changes) {
        text.out.text("[");
        if (form.reads) parameter(text, originRead);
        if (form.reads && form.changes) text.out.text(", ");
        if (form.changes) parameter(text, originChange);
        text.out.text("]");
    }
    text.out.text("(");
    const end = form.end;
    const planned = end === null ? null : end.trait;
    const traits = form.traits;
    if (planned !== null) text.name(planned);
    else if (traits === null) text.intrinsic("Movable");
    if (traits !== null) {
        for (let i: uint32 = 0; i < traits.count; i += 1) {
            if (i !== 0 || planned !== null) text.out.text(", ");
            const trait = text.tree.bindings.item(traits, i);
            text.name(trait);
        }
    }
    const copies = form.copies.trait;
    if (copies !== null) {
        text.out.text(", ");
        text.intrinsic(copies);
    }
    if (end !== null && !form.copies.bits) {
        text.out.text(", not ");
        text.intrinsic("Deinitable");
        text.out.text(" else \"a defect of the compiler: a value that is not released\"");
    }
    text.out.text("):");
    if (end === null || planned === null) return;
    text.out.depth += 1;
    text.out.line();
    text.out.text("comptime Error = ");
    const error = end.error;
    if (error === null) text.intrinsic("Never");
    else text.type(error);
    text.out.depth -= 1;
}
