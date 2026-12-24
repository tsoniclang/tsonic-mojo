import { Id } from "@base/id";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import { ClosureBuild } from "@core/build";
import type { ClosureId } from "@core/key";
import type { OperationRow } from "@core/operation";
import type { Verified } from "@core/verified";
import { type borrow, is, type uint32 } from "@platform/core";
import type { BodyList } from "@program/body-list";
import type { Program } from "@program/program";
import { Stays } from "@program/stays";
import type { TypeId } from "@types/type-rows";

// Where the environment of each closure lies.
export class Environments {
    // By closure: one if its environment is in a block.
    private blocks: Uint32Vector;
    // By type: one for a function type of which some value has an environment in a block.
    private owners: Uint32Vector;

    constructor(program: Program, bodies: BodyList) {
        this.blocks = zeros(program.rows.closures.count());
        this.owners = zeros(program.types.count());
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const code: borrow<Verified> = bodies.code(program, body);
            const stays = new Stays(code.body);
            for (let position: uint32 = 0; position < code.body.rows.operations.count(); position += 1) {
                const id = new Id<OperationRow>(position);
                const operation = code.body.rows.operations.at(id).operation;
                // An environment without captures is a constant.
                if (!is<ClosureBuild>(operation) || operation.captures.count === 0 || stays.inside(id)) continue;
                this.blocks.replace(operation.body.position, 1);
                this.owners.replace(code.body.rows.slots.at(operation.result).type.position, 1);
            }
        }
    }

    block(closure: ClosureId): boolean { return this.blocks.at(closure.position) !== 0; }
    owned(type: TypeId): boolean { return this.owners.at(type.position) !== 0; }
}
