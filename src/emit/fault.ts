import type { Block } from "@core/block";
import { Choose, Leave, Loop, Protect, Scope, ThrowExit } from "@core/control";
import type { OperationId } from "@core/operation";
import { is, type uint32 } from "@platform/core";
import type { Source } from "./source.js";

function failing(source: Source, id: OperationId): boolean {
    if (source.fails(id)) return true;
    const operation = source.code.body.rows.operations.at(id).operation;
    if (is<Leave>(operation)) return is<ThrowExit>(operation.exit);
    if (is<Scope>(operation)) return fails(source, operation.body);
    if (is<Choose>(operation)) return fails(source, operation.yes) || fails(source, operation.no);
    if (is<Loop>(operation)) return fails(source, operation.body) || fails(source, operation.step);
    if (!is<Protect>(operation)) return false;
    const handler = operation.handler;
    const finalizer = operation.finalizer;
    if (handler === null ? fails(source, operation.body) : fails(source, handler.body)) return true;
    return finalizer !== null && fails(source, finalizer.body);
}

// Whether an error can leave this block.
export function fails(source: Source, block: Block): boolean {
    for (let position: uint32 = 0; position < block.count; position += 1) {
        if (failing(source, source.code.body.rows.operation(block, position))) return true;
    }
    return false;
}
