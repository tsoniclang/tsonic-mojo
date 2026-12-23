import { ThrowExit, Leave } from "@core/control";
import { wayFailed, wayLeft, wayReleased } from "@core/edge";
import { rootScope } from "@core/marks";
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
