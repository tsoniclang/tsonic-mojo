import type { Block } from "@core/block";
import { Choose, Leave, Loop, Protect, Scope, ThrowExit } from "@core/control";
import { wayFailed, wayLeft, wayReleased } from "@core/edge";
import { rootScope } from "@core/marks";
import type { OperationId } from "@core/operation";
import type { ScopeExit } from "@core/release";
import type { Verified } from "@core/verified";
import { is, type uint32 } from "@platform/core";

function raises(code: Verified, exit: ScopeExit): boolean {
    const way = exit.edge.way;
    if (way.same(wayFailed) || way.same(wayReleased)) return true;
    if (!way.same(wayLeft)) return false;
    const operation = code.body.rows.operations.at(exit.edge.operation).operation;
    return is<Leave>(operation) && is<ThrowExit>(operation.exit);
}

// Whether an error can leave the body. Its root scope has a row for every way out.
export function canFail(code: Verified): boolean {
    const exits = code.facts.scopes.at(rootScope());
    for (let position: uint32 = 0; position < exits.count; position += 1) {
        if (raises(code, code.facts.exits.at(code.facts.pool.at(exits, position)))) return true;
    }
    return false;
}

function failing(code: Verified, id: OperationId): boolean {
    const operation = code.body.rows.operations.at(id).operation;
    if (is<Leave>(operation)) return is<ThrowExit>(operation.exit);
    if (is<Scope>(operation)) return fails(code, operation.body);
    if (is<Choose>(operation)) return fails(code, operation.yes) || fails(code, operation.no);
    if (is<Loop>(operation)) return fails(code, operation.body) || fails(code, operation.step);
    if (!is<Protect>(operation)) return code.facts.operations.at(id).fails;
    const handler = operation.handler;
    const finalizer = operation.finalizer;
    if (handler === null ? fails(code, operation.body) : fails(code, handler.body)) return true;
    return finalizer !== null && fails(code, finalizer.body);
}

// Whether an error can leave this block.
export function fails(code: Verified, block: Block): boolean {
    for (let position: uint32 = 0; position < block.count; position += 1) {
        if (failing(code, code.body.rows.operation(block, position))) return true;
    }
    return false;
}
